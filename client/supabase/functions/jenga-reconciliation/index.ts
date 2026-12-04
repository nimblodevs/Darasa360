import {
  authenticateRequest,
  buildCorsHeaders,
  buildFullStatementSignaturePlaintext,
  fetchJengaAccessToken,
  getJengaBaseUrl,
  isLiveJengaConfigured,
  jsonResponse,
  signJengaPayload,
  userHasTenantModule,
} from '../_shared/jenga.ts';

interface JengaStatementTx {
  reference?: string;
  date?: string;
  postedDateTime?: string;
  description?: string;
  amount?: string | number;
  serial?: string;
}

function normalizeRef(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase();
}

function amountsMatch(a: number, b: number): boolean {
  return Math.abs(Math.round(a * 100) - Math.round(b * 100)) <= 1;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }

  try {
    const { user, profile, service } = await authenticateRequest(req);
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action ?? 'list_runs');
    const requestedTenantId = String(body.tenantId ?? profile.tenant_id ?? '').trim();

    if (!requestedTenantId) {
      return jsonResponse(req, 400, { error: 'A school tenant context is required.' });
    }
    if (!profile.is_platform_admin && profile.tenant_id !== requestedTenantId) {
      return jsonResponse(req, 403, { error: 'Cross-tenant reconciliation access is not permitted.' });
    }

    const canManageFinance =
      (await userHasTenantModule(
        service,
        user.id,
        requestedTenantId,
        profile.role,
        profile.is_platform_admin,
        'finance'
      )) ||
      (await userHasTenantModule(
        service,
        user.id,
        requestedTenantId,
        profile.role,
        profile.is_platform_admin,
        'organization'
      ));

    if (!canManageFinance) {
      return jsonResponse(req, 403, { error: 'Finance or Organization permission is required.' });
    }

    if (action === 'list_runs') {
      const { data: runs, error: runsErr } = await service
        .from('jenga_reconciliation_runs')
        .select('*')
        .eq('tenant_id', requestedTenantId)
        .order('created_at', { ascending: false })
        .limit(50);

      if (runsErr) {
        return jsonResponse(req, 500, { error: runsErr.message });
      }
      return jsonResponse(req, 200, { runs: runs ?? [] });
    }

    if (action === 'get_run') {
      const runId = String(body.runId ?? '').trim();
      if (!runId) {
        return jsonResponse(req, 400, { error: 'runId is required.' });
      }

      const { data: run, error: runErr } = await service
        .from('jenga_reconciliation_runs')
        .select('*')
        .eq('id', runId)
        .eq('tenant_id', requestedTenantId)
        .single();

      if (runErr || !run) {
        return jsonResponse(req, 404, { error: 'Reconciliation run not found.' });
      }

      const { data: items } = await service
        .from('jenga_reconciliation_items')
        .select('*')
        .eq('run_id', run.id)
        .eq('tenant_id', requestedTenantId)
        .order('created_at', { ascending: true });

      return jsonResponse(req, 200, { run, items: items ?? [] });
    }

    if (action === 'resolve_item') {
      const itemId = String(body.itemId ?? '').trim();
      const note = String(body.note ?? '').trim().slice(0, 300);
      if (!itemId) {
        return jsonResponse(req, 400, { error: 'itemId is required.' });
      }
      if (note.length < 3) {
        return jsonResponse(req, 400, { error: 'Provide a short resolution note (at least 3 characters).' });
      }

      const { data: item, error: itemErr } = await service
        .from('jenga_reconciliation_items')
        .select('*')
        .eq('id', itemId)
        .eq('tenant_id', requestedTenantId)
        .single();

      if (itemErr || !item) {
        return jsonResponse(req, 404, { error: 'Reconciliation item not found.' });
      }

      const { data: updatedItem } = await service
        .from('jenga_reconciliation_items')
        .update({
          match_status: 'MANUALLY_RESOLVED',
          resolution_note: note,
        })
        .eq('id', item.id)
        .select('*')
        .single();

      const { data: remainingItems } = await service
        .from('jenga_reconciliation_items')
        .select('match_status')
        .eq('run_id', item.run_id)
        .eq('tenant_id', requestedTenantId);

      const unresolvedCount = (remainingItems ?? []).filter((r) =>
        ['UNMATCHED_STATEMENT', 'MISSING_IN_STATEMENT', 'AMOUNT_MISMATCH'].includes(r.match_status)
      ).length;

      const { data: updatedRun } = await service
        .from('jenga_reconciliation_runs')
        .update({
          status: unresolvedCount === 0 ? 'RECONCILED' : 'VARIANCE_FLAGGED',
        })
        .eq('id', item.run_id)
        .select('*')
        .single();

      await service.from('audit_logs').insert({
        tenant_id: requestedTenantId,
        actor_id: user.id,
        action: 'JENGA_RECON_ITEM_RESOLVED',
        entity_type: 'JengaReconciliationItem',
        entity_id: item.id,
        new_values: { note, run_id: item.run_id },
      });

      return jsonResponse(req, 200, {
        item: updatedItem ?? item,
        run: updatedRun ?? null,
      });
    }

    if (action !== 'run_eod') {
      return jsonResponse(req, 400, { error: 'Unsupported reconciliation action.' });
    }

    const fromDate = String(body.fromDate ?? '').trim();
    const toDate = String(body.toDate ?? fromDate).trim();
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(fromDate) || !dateRegex.test(toDate)) {
      return jsonResponse(req, 400, { error: 'fromDate and toDate must use YYYY-MM-DD format.' });
    }
    const fromMs = Date.parse(`${fromDate}T00:00:00.000Z`);
    const toMs = Date.parse(`${toDate}T00:00:00.000Z`);
    if (Number.isNaN(fromMs) || Number.isNaN(toMs) || fromMs > toMs) {
      return jsonResponse(req, 400, { error: 'fromDate must be on or before toDate.' });
    }
    if ((toMs - fromMs) / 86_400_000 > 31) {
      return jsonResponse(req, 400, {
        error: 'Statement reconciliation range cannot exceed 31 days per run.',
      });
    }

    const limit = Math.max(1, Math.min(500, Math.round(Number(body.limit ?? 200))));

    const { data: tenantConfig } = await service
      .from('jenga_merchant_configs')
      .select('*')
      .eq('tenant_id', requestedTenantId)
      .maybeSingle();

    const accountNumber =
      tenantConfig?.account_number || Deno.env.get('JENGA_DEFAULT_ACCOUNT_NUMBER')?.trim() || '';
    const countryCode = (
      tenantConfig?.country_code ||
      Deno.env.get('JENGA_DEFAULT_COUNTRY_CODE')?.trim() ||
      'KE'
    ).toUpperCase();

    if (!accountNumber) {
      return jsonResponse(req, 409, {
        error: 'Configure your Equity settlement account under Finance Setup -> M-Pesa (Jenga) first.',
      });
    }

    if (!isLiveJengaConfigured()) {
      return jsonResponse(req, 503, {
        error: 'Jenga API server credentials are not configured on the Edge Function runtime.',
      });
    }

    const accessToken = await fetchJengaAccessToken();
    const privateKeyPem = Deno.env.get('JENGA_PRIVATE_KEY_PEM')?.trim() ?? '';
    const signaturePlaintext = buildFullStatementSignaturePlaintext({
      accountNumber,
      countryCode,
      toDate,
    });
    const signature = await signJengaPayload(signaturePlaintext, privateKeyPem);

    const statementRes = await fetch(
      `${getJengaBaseUrl()}/v3-apis/account-api/v3.0/accounts/fullStatement`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
          Signature: signature,
        },
        body: JSON.stringify({
          countryCode,
          accountNumber,
          fromDate,
          toDate,
          limit,
        }),
      }
    );

    const statementPayload = (await statementRes.json()) as {
      status?: boolean;
      code?: number;
      message?: string;
      data?: {
        accountNumber?: string;
        currency?: string;
        balance?: string | number;
        transactions?: JengaStatementTx[];
      };
    };

    if (!statementRes.ok || statementPayload.status === false || !statementPayload.data) {
      return jsonResponse(req, 502, {
        error:
          statementPayload.message ||
          `Failed to retrieve Jenga account full statement (${statementRes.status}).`,
      });
    }

    const rangeStartIso = `${fromDate}T00:00:00.000Z`;
    const rangeEndIso = `${toDate}T23:59:59.999Z`;

    const [{ data: stkRequests }, { data: feePayments }, { data: pesalinkTransfers }] =
      await Promise.all([
        service
          .from('jenga_payment_requests')
          .select('*')
          .eq('tenant_id', requestedTenantId)
          .eq('status', 'SUCCEEDED')
          .gte('created_at', rangeStartIso)
          .lte('created_at', rangeEndIso),
        service
          .from('fee_payments')
          .select('*')
          .eq('tenant_id', requestedTenantId)
          .in('method', ['MPESA', 'BANK'])
          .gte('paid_at', rangeStartIso)
          .lte('paid_at', rangeEndIso),
        service
          .from('jenga_pesalink_transfers')
          .select('*')
          .eq('tenant_id', requestedTenantId)
          .eq('status', 'SUCCEEDED')
          .gte('created_at', rangeStartIso)
          .lte('created_at', rangeEndIso),
      ]);

    const matchedStkIds = new Set<string>();
    const matchedFeePaymentIds = new Set<string>();
    const matchedPesaLinkIds = new Set<string>();

    const statementTxs = statementPayload.data.transactions ?? [];
    let creditsTotal = 0;
    let debitsTotal = 0;
    let matchedCount = 0;
    let unmatchedStatementCount = 0;
    let varianceAmount = 0;

    const itemRows: Array<Record<string, unknown>> = [];

    for (const tx of statementTxs) {
      const signedAmount = Number(tx.amount ?? 0);
      const direction = signedAmount < 0 ? 'DEBIT' : 'CREDIT';
      const absAmount = Math.round(Math.abs(signedAmount) * 100) / 100;
      const stmtRef = normalizeRef(tx.reference);
      const stmtDesc = String(tx.description ?? tx.reference ?? 'Statement transaction').trim();
      const stmtHaystack = `${stmtRef} ${stmtDesc.toUpperCase()}`;

      if (direction === 'CREDIT') {
        creditsTotal += absAmount;

        const stkMatch = (stkRequests ?? []).find((r) => {
          if (matchedStkIds.has(r.id)) return false;
          const refCandidates = [r.telco_reference, r.payment_ref, r.jenga_transaction_id]
            .map(normalizeRef)
            .filter(Boolean);
          return refCandidates.some((cand) => stmtHaystack.includes(cand));
        });

        if (stkMatch) {
          matchedStkIds.add(stkMatch.id);
          const expectedMajor = Math.round(Number(stkMatch.amount_cents)) / 100;
          const isExact = amountsMatch(absAmount, expectedMajor);
          if (isExact) {
            matchedCount += 1;
          } else {
            varianceAmount += Math.abs(absAmount - expectedMajor);
          }
          // Mark linked fee payment if same id so we do not duplicate it as missing
          matchedFeePaymentIds.add(stkMatch.id);

          itemRows.push({
            tenant_id: requestedTenantId,
            source: 'STATEMENT',
            statement_reference: tx.reference ?? null,
            serial: tx.serial ?? null,
            posted_at: tx.postedDateTime ? new Date(tx.postedDateTime).toISOString() : null,
            transaction_date: tx.date ?? null,
            description: stmtDesc,
            direction,
            amount: absAmount,
            match_status: isExact ? 'MATCHED' : 'AMOUNT_MISMATCH',
            matched_entity_type: 'JENGA_STK',
            matched_entity_id: stkMatch.id,
            matched_reference: stkMatch.telco_reference ?? stkMatch.payment_ref,
            ledger_amount: expectedMajor,
          });
          continue;
        }

        const feeMatch = (feePayments ?? []).find((fp) => {
          if (matchedFeePaymentIds.has(fp.id)) return false;
          const fpRef = normalizeRef(fp.reference);
          return Boolean(fpRef) && stmtHaystack.includes(fpRef);
        });

        if (feeMatch) {
          matchedFeePaymentIds.add(feeMatch.id);
          const expectedMajor = Number(feeMatch.amount ?? 0);
          const isExact = amountsMatch(absAmount, expectedMajor);
          if (isExact) {
            matchedCount += 1;
          } else {
            varianceAmount += Math.abs(absAmount - expectedMajor);
          }
          itemRows.push({
            tenant_id: requestedTenantId,
            source: 'STATEMENT',
            statement_reference: tx.reference ?? null,
            serial: tx.serial ?? null,
            posted_at: tx.postedDateTime ? new Date(tx.postedDateTime).toISOString() : null,
            transaction_date: tx.date ?? null,
            description: stmtDesc,
            direction,
            amount: absAmount,
            match_status: isExact ? 'MATCHED' : 'AMOUNT_MISMATCH',
            matched_entity_type: 'FEE_PAYMENT',
            matched_entity_id: feeMatch.id,
            matched_reference: feeMatch.reference ?? null,
            ledger_amount: expectedMajor,
          });
          continue;
        }

        unmatchedStatementCount += 1;
        varianceAmount += absAmount;
        itemRows.push({
          tenant_id: requestedTenantId,
          source: 'STATEMENT',
          statement_reference: tx.reference ?? null,
          serial: tx.serial ?? null,
          posted_at: tx.postedDateTime ? new Date(tx.postedDateTime).toISOString() : null,
          transaction_date: tx.date ?? null,
          description: stmtDesc,
          direction,
          amount: absAmount,
          match_status: 'UNMATCHED_STATEMENT',
        });
      } else {
        debitsTotal += absAmount;

        const plMatch = (pesalinkTransfers ?? []).find((t) => {
          if (matchedPesaLinkIds.has(t.id)) return false;
          const refCandidates = [t.transfer_reference, t.jenga_transaction_id]
            .map(normalizeRef)
            .filter(Boolean);
          return refCandidates.some((cand) => stmtHaystack.includes(cand));
        });

        if (plMatch) {
          matchedPesaLinkIds.add(plMatch.id);
          const expectedMajor = Math.round(Number(plMatch.amount_cents)) / 100;
          const isExact = amountsMatch(absAmount, expectedMajor);
          if (isExact) {
            matchedCount += 1;
          } else {
            varianceAmount += Math.abs(absAmount - expectedMajor);
          }
          itemRows.push({
            tenant_id: requestedTenantId,
            source: 'STATEMENT',
            statement_reference: tx.reference ?? null,
            serial: tx.serial ?? null,
            posted_at: tx.postedDateTime ? new Date(tx.postedDateTime).toISOString() : null,
            transaction_date: tx.date ?? null,
            description: stmtDesc,
            direction,
            amount: absAmount,
            match_status: isExact ? 'MATCHED' : 'AMOUNT_MISMATCH',
            matched_entity_type: 'PESALINK_TRANSFER',
            matched_entity_id: plMatch.id,
            matched_reference: plMatch.transfer_reference,
            ledger_amount: expectedMajor,
          });
          continue;
        }

        unmatchedStatementCount += 1;
        varianceAmount += absAmount;
        itemRows.push({
          tenant_id: requestedTenantId,
          source: 'STATEMENT',
          statement_reference: tx.reference ?? null,
          serial: tx.serial ?? null,
          posted_at: tx.postedDateTime ? new Date(tx.postedDateTime).toISOString() : null,
          transaction_date: tx.date ?? null,
          description: stmtDesc,
          direction,
          amount: absAmount,
          match_status: 'UNMATCHED_STATEMENT',
        });
      }
    }

    let missingFromStatementCount = 0;

    for (const r of stkRequests ?? []) {
      if (matchedStkIds.has(r.id)) continue;
      const major = Math.round(Number(r.amount_cents)) / 100;
      missingFromStatementCount += 1;
      varianceAmount += major;
      matchedFeePaymentIds.add(r.id);
      itemRows.push({
        tenant_id: requestedTenantId,
        source: 'LEDGER_ONLY',
        statement_reference: null,
        transaction_date: String(r.created_at).slice(0, 10),
        description: `Unsettled in bank statement: M-Pesa ${r.purpose} (${r.telco_reference ?? r.payment_ref})`,
        direction: 'CREDIT',
        amount: major,
        match_status: 'MISSING_IN_STATEMENT',
        matched_entity_type: 'JENGA_STK',
        matched_entity_id: r.id,
        matched_reference: r.telco_reference ?? r.payment_ref,
        ledger_amount: major,
      });
    }

    for (const t of pesalinkTransfers ?? []) {
      if (matchedPesaLinkIds.has(t.id)) continue;
      const major = Math.round(Number(t.amount_cents)) / 100;
      missingFromStatementCount += 1;
      varianceAmount += major;
      itemRows.push({
        tenant_id: requestedTenantId,
        source: 'LEDGER_ONLY',
        statement_reference: null,
        transaction_date: String(t.created_at).slice(0, 10),
        description: `Missing in bank statement: PesaLink to ${t.destination_name} (${t.transfer_reference})`,
        direction: 'DEBIT',
        amount: major,
        match_status: 'MISSING_IN_STATEMENT',
        matched_entity_type: 'PESALINK_TRANSFER',
        matched_entity_id: t.id,
        matched_reference: t.transfer_reference,
        ledger_amount: major,
      });
    }

    const closingBalance = Number(statementPayload.data.balance ?? 0);
    const hasDiscrepancies =
      unmatchedStatementCount > 0 ||
      missingFromStatementCount > 0 ||
      itemRows.some((r) => r.match_status === 'AMOUNT_MISMATCH');

    const { data: createdRun, error: runInsertErr } = await service
      .from('jenga_reconciliation_runs')
      .insert({
        tenant_id: requestedTenantId,
        actor_user_id: user.id,
        account_number: accountNumber,
        country_code: countryCode,
        from_date: fromDate,
        to_date: toDate,
        currency: String(statementPayload.data.currency || 'KES').toUpperCase(),
        closing_balance: Number.isFinite(closingBalance) ? closingBalance : null,
        statement_credits_total: Math.round(creditsTotal * 100) / 100,
        statement_debits_total: Math.round(debitsTotal * 100) / 100,
        total_statement_lines: statementTxs.length,
        matched_count: matchedCount,
        unmatched_statement_count: unmatchedStatementCount,
        missing_from_statement_count: missingFromStatementCount,
        variance_amount: Math.round(varianceAmount * 100) / 100,
        status: hasDiscrepancies ? 'VARIANCE_FLAGGED' : 'RECONCILED',
      })
      .select('*')
      .single();

    if (runInsertErr || !createdRun) {
      return jsonResponse(req, 500, { error: 'Failed to store reconciliation run.' });
    }

    let persistedItems: unknown[] = [];
    if (itemRows.length > 0) {
      const { data: insertedItems } = await service
        .from('jenga_reconciliation_items')
        .insert(itemRows.map((row) => ({ ...row, run_id: createdRun.id })))
        .select('*');
      persistedItems = insertedItems ?? [];
    }

    await service.from('audit_logs').insert({
      tenant_id: requestedTenantId,
      actor_id: user.id,
      action: 'JENGA_EOD_RECONCILIATION',
      entity_type: 'JengaReconciliationRun',
      entity_id: createdRun.id,
      new_values: {
        from_date: fromDate,
        to_date: toDate,
        matched_count: matchedCount,
        unmatched_statement_count: unmatchedStatementCount,
        missing_from_statement_count: missingFromStatementCount,
        status: createdRun.status,
      },
    });

    return jsonResponse(req, 200, {
      run: createdRun,
      items: persistedItems,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected reconciliation error.';
    const status = message.startsWith('UNAUTHORIZED')
      ? 401
      : message.startsWith('FORBIDDEN')
        ? 403
        : message.startsWith('INVALID_')
          ? 400
          : 500;
    return jsonResponse(req, status, { error: message });
  }
});
