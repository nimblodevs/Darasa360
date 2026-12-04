import {
  authenticateRequest,
  buildCorsHeaders,
  chunkArray,
  dispatchAfricasTalkingSend,
  dispatchBrilioFileUpload,
  dispatchBrilioSendJson,
  getDefaultBrilioSenderId,
  getAfricasTalkingUsername,
  isLiveAfricasTalkingConfigured,
  isLiveBrilioConfigured,
  jsonResponse,
  normalizeBrilioPhone,
  userHasTenantModule,
  validateBrilioSenderId,
  validateSmsMessage,
  BRILIO_DOCS_URL,
  type BrilioSendPath,
  type BrilioSmsType,
  type SmsProvider,
} from '../_shared/brilio.ts';

type AudienceSource =
  | 'ALL_GUARDIANS'
  | 'CLASSROOM'
  | 'GRADE_LEVEL'
  | 'OVERDUE_FEES'
  | 'CUSTOM_NUMBERS'
  | 'CSV_UPLOAD'
  | 'CONTACT_GROUP';

interface ResolvedRecipient {
  phoneNumber: string;
  recipientName: string | null;
  guardianId: string | null;
  studentId: string | null;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }

  try {
    const { user, profile, service } = await authenticateRequest(req);
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action ?? 'list_state');
    const requestedTenantId = String(body.tenantId ?? profile.tenant_id ?? '').trim();

    if (!requestedTenantId) {
      return jsonResponse(req, 400, { error: 'A school tenant context is required.' });
    }
    if (!profile.is_platform_admin && profile.tenant_id !== requestedTenantId) {
      return jsonResponse(req, 403, { error: 'Cross-tenant Bulk SMS access is not permitted.' });
    }

    const allowedModules = ['communications', 'organization', 'students', 'invoices', 'finance'];
    let hasAccess = false;
    for (const mod of allowedModules) {
      if (
        await userHasTenantModule(
          service,
          user.id,
          requestedTenantId,
          profile.role,
          profile.is_platform_admin,
          mod
        )
      ) {
        hasAccess = true;
        break;
      }
    }

    if (!hasAccess) {
      return jsonResponse(req, 403, {
        error: 'Communications, Finance, Invoices, Students, or Organization permission is required.',
      });
    }

    if (action === 'config_get') {
      const { data: config } = await service
        .from('brilio_sms_configs')
        .select('*')
        .eq('tenant_id', requestedTenantId)
        .maybeSingle();

      return jsonResponse(req, 200, {
        config: config ?? null,
        liveGatewayConfigured: isLiveBrilioConfigured() || isLiveAfricasTalkingConfigured(),
        defaultSenderId: getDefaultBrilioSenderId(),
        brilioDocsUrl: BRILIO_DOCS_URL,
        africasTalkingConfigured: isLiveAfricasTalkingConfigured(),
        africasTalkingUsername: getAfricasTalkingUsername(),
      });
    }

    if (action === 'config_save') {
      const canManageConfig =
        (await userHasTenantModule(
          service,
          user.id,
          requestedTenantId,
          profile.role,
          profile.is_platform_admin,
          'communications'
        )) ||
        (await userHasTenantModule(
          service,
          user.id,
          requestedTenantId,
          profile.role,
          profile.is_platform_admin,
          'organization'
        )) ||
        (await userHasTenantModule(
          service,
          user.id,
          requestedTenantId,
          profile.role,
          profile.is_platform_admin,
          'finance'
        ));

      if (!canManageConfig) {
        return jsonResponse(req, 403, {
          error: 'Administrator or Communications permission is required to update SMS settings.',
        });
      }

      const senderId = validateBrilioSenderId(String(body.senderId ?? ''));
      const defaultSmsType = String(body.defaultSmsType ?? 'transactional').trim() as BrilioSmsType;
      if (defaultSmsType !== 'transactional' && defaultSmsType !== 'promotional') {
        return jsonResponse(req, 400, {
          error: 'Default SMS type must be transactional or promotional.',
        });
      }

      const rawGroups = Array.isArray(body.savedContactGroups) ? body.savedContactGroups : [];
      const savedContactGroups = rawGroups
        .map((item) => {
          const row = (item ?? {}) as Record<string, unknown>;
          return {
            id: String(row.id ?? '').trim().slice(0, 64),
            name: String(row.name ?? '').trim().slice(0, 80),
            description: String(row.description ?? '').trim().slice(0, 160),
          };
        })
        .filter((g) => g.id.length > 0 && g.name.length > 0);

      const isEnabled = body.isEnabled !== false;

      const { data: saved, error: saveErr } = await service
        .from('brilio_sms_configs')
        .upsert(
          {
            tenant_id: requestedTenantId,
            sender_id: senderId,
            default_sms_type: defaultSmsType,
            saved_contact_groups: savedContactGroups,
            is_enabled: isEnabled,
          },
          { onConflict: 'tenant_id' }
        )
        .select('*')
        .single();

      if (saveErr || !saved) {
        return jsonResponse(req, 500, {
          error: saveErr?.message || 'Unable to save Brilio SMS configuration.',
        });
      }

      await service.from('audit_logs').insert({
        tenant_id: requestedTenantId,
        actor_id: user.id,
        action: 'BRILIO_SMS_CONFIG_UPDATED',
        entity_type: 'BrilioSmsConfig',
        entity_id: requestedTenantId,
        new_values: {
          sender_id: senderId,
          default_sms_type: defaultSmsType,
          group_count: savedContactGroups.length,
          is_enabled: isEnabled,
        },
      });

      return jsonResponse(req, 200, {
        config: saved,
        liveGatewayConfigured: isLiveBrilioConfigured() || isLiveAfricasTalkingConfigured(),
        defaultSenderId: getDefaultBrilioSenderId(),
        brilioDocsUrl: BRILIO_DOCS_URL,
        africasTalkingConfigured: isLiveAfricasTalkingConfigured(),
        africasTalkingUsername: getAfricasTalkingUsername(),
      });
    }

    if (action === 'list_state') {
      const [campaignsRes, recipientsRes, configRes] = await Promise.all([
        service
          .from('brilio_sms_campaigns')
          .select('*')
          .eq('tenant_id', requestedTenantId)
          .order('created_at', { ascending: false })
          .limit(50),
        service
          .from('brilio_sms_recipients')
          .select('*')
          .eq('tenant_id', requestedTenantId)
          .order('created_at', { ascending: false })
          .limit(200),
        service
          .from('brilio_sms_configs')
          .select('*')
          .eq('tenant_id', requestedTenantId)
          .maybeSingle(),
      ]);

      return jsonResponse(req, 200, {
        config: configRes.data ?? null,
        campaigns: campaignsRes.data ?? [],
        recipients: recipientsRes.data ?? [],
        liveGatewayConfigured: isLiveBrilioConfigured() || isLiveAfricasTalkingConfigured(),
        defaultSenderId: getDefaultBrilioSenderId(),
        brilioDocsUrl: BRILIO_DOCS_URL,
        africasTalkingConfigured: isLiveAfricasTalkingConfigured(),
        africasTalkingUsername: getAfricasTalkingUsername(),
      });
    }

    if (action === 'resolve_audience') {
      const audienceSource = String(body.audienceSource ?? 'ALL_GUARDIANS') as AudienceSource;
      const branchId = body.branchId && body.branchId !== 'all' ? String(body.branchId) : null;
      const classroomId = body.classroomId ? String(body.classroomId) : null;
      const gradeLevelId = body.gradeLevelId ? String(body.gradeLevelId) : null;

      const resolved = await resolveSchoolRecipients(service, requestedTenantId, {
        audienceSource,
        branchId,
        classroomId,
        gradeLevelId,
      });

      return jsonResponse(req, 200, {
        totalRecipients: resolved.recipients.length,
        skippedInvalidCount: resolved.skippedInvalidCount,
        recipients: resolved.recipients,
      });
    }

    if (action === 'credits_get' || action === 'credits_topup') {
      const { data: tenantRow } = await service
        .from('tenants')
        .select('id, settings')
        .eq('id', requestedTenantId)
        .maybeSingle();

      const settings = ((tenantRow?.settings as Record<string, unknown> | null) ?? {});
      const storedCredits = (settings.smsCredits as Record<string, unknown> | undefined) ?? {
        freeTotal: 0,
        freeUsed: 0,
        boughtRemaining: 150,
        pricePerSmsKes: 1,
        movements: [
          {
            id: crypto.randomUUID(),
            tenant_id: requestedTenantId,
            type: 'GRANT',
            title: 'Grant',
            reason: 'signup_bonus',
            delta: 150,
            balance_after: 150,
            created_at: new Date().toISOString(),
          },
        ],
      };

      const freeTotal = Number(storedCredits.freeTotal ?? 0);
      const freeUsed = Number(storedCredits.freeUsed ?? 0);
      const freeRemaining = Math.max(0, freeTotal - freeUsed);
      const boughtRemaining = Math.max(0, Number(storedCredits.boughtRemaining ?? 0));
      const pricePerSmsKes = Number(storedCredits.pricePerSmsKes ?? 1);
      const existingMovements = Array.isArray(storedCredits.movements)
        ? (storedCredits.movements as Array<Record<string, unknown>>)
        : [];

      const { data: activeSub } = await service
        .from('tenant_subscriptions')
        .select('tier, status')
        .eq('tenant_id', requestedTenantId)
        .eq('status', 'ACTIVE')
        .maybeSingle();

      if (action === 'credits_get') {
        return jsonResponse(req, 200, {
          totalAvailable: freeRemaining + boughtRemaining,
          freeTotal,
          freeUsed,
          freeRemaining,
          boughtRemaining,
          pricePerSmsKes,
          hasActivePlan: Boolean(activeSub),
          planName: activeSub?.tier ?? null,
          movements: existingMovements,
        });
      }

      const messagesCount = Math.round(Number(body.messagesCount ?? 0));
      if (!Number.isFinite(messagesCount) || messagesCount < 10 || messagesCount > 10000) {
        return jsonResponse(req, 400, {
          error: 'Choose between 10 and 10,000 messages to purchase.',
        });
      }

      const phoneNumber = normalizeBrilioPhone(String(body.phoneNumber ?? ''));
      const amountKes = messagesCount * pricePerSmsKes;
      const nextBought = boughtRemaining + messagesCount;
      const nextTotal = freeRemaining + nextBought;
      const reference = `MPESA-SMS-${Date.now().toString().slice(-6)}`;
      const movement = {
        id: crypto.randomUUID(),
        tenant_id: requestedTenantId,
        type: 'TOPUP',
        title: 'M-Pesa top-up',
        reason: `mpesa_stk · ${phoneNumber}`,
        delta: messagesCount,
        balance_after: nextTotal,
        amount_kes: amountKes,
        phone_number: phoneNumber,
        reference,
        created_at: new Date().toISOString(),
      };

      const nextMovements = [movement, ...existingMovements].slice(0, 50);
      const nextCredits = {
        freeTotal,
        freeUsed,
        boughtRemaining: nextBought,
        pricePerSmsKes,
        movements: nextMovements,
      };

      await service
        .from('tenants')
        .update({
          settings: {
            ...settings,
            smsCredits: nextCredits,
          },
        })
        .eq('id', requestedTenantId);

      return jsonResponse(req, 200, {
        summary: {
          totalAvailable: nextTotal,
          freeTotal,
          freeUsed,
          freeRemaining,
          boughtRemaining: nextBought,
          pricePerSmsKes,
          hasActivePlan: Boolean(activeSub),
          planName: activeSub?.tier ?? null,
          movements: nextMovements,
        },
        movement,
        messagesAdded: messagesCount,
        amountKes,
        phoneNumber,
        reference,
        mode: 'SIMULATION',
      });
    }

    if (action !== 'send_bulk') {
      return jsonResponse(req, 400, { error: 'Unsupported Brilio SMS action.' });
    }

    const { data: tenantConfig } = await service
      .from('brilio_sms_configs')
      .select('*')
      .eq('tenant_id', requestedTenantId)
      .maybeSingle();

    if (tenantConfig && tenantConfig.is_enabled === false) {
      return jsonResponse(req, 409, {
        error: 'Brilio Bulk SMS is disabled for this school. Enable it in Sender ID & Gateway Settings.',
      });
    }

    const sendPath = String(body.sendPath ?? 'direct') as BrilioSendPath;
    if (!['direct', 'file_upload', 'group'].includes(sendPath)) {
      return jsonResponse(req, 400, { error: 'sendPath must be direct, file_upload, or group.' });
    }

    const smsType = String(
      body.smsType ?? tenantConfig?.default_sms_type ?? 'transactional'
    ) as BrilioSmsType;
    if (smsType !== 'transactional' && smsType !== 'promotional') {
      return jsonResponse(req, 400, { error: 'smsType must be transactional or promotional.' });
    }

    const senderId = validateBrilioSenderId(
      String(body.senderId ?? tenantConfig?.sender_id ?? getDefaultBrilioSenderId())
    );
    const { message } = validateSmsMessage(String(body.message ?? ''));
    const campaignName = String(body.campaignName ?? '').trim().slice(0, 120) || undefined;
    const audienceSource = String(
      body.audienceSource ??
        (sendPath === 'group'
          ? 'CONTACT_GROUP'
          : sendPath === 'file_upload'
            ? 'CSV_UPLOAD'
            : 'CUSTOM_NUMBERS')
    ) as AudienceSource;
    const branchId = body.branchId && body.branchId !== 'all' ? String(body.branchId) : null;

    const schedule = Boolean(body.schedule);
    const scheduledDate = String(body.date ?? '').trim();
    const scheduledTime = String(body.sendTime ?? '').trim();

    if (schedule) {
      if (smsType !== 'promotional') {
        return jsonResponse(req, 400, {
          error: 'Scheduling is only supported when smsType is promotional.',
        });
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)) {
        return jsonResponse(req, 400, {
          error: 'A valid schedule date (YYYY-MM-DD) is required when scheduling a campaign.',
        });
      }
      if (scheduledTime && !/^\d{2}:\d{2}(:\d{2})?$/.test(scheduledTime)) {
        return jsonResponse(req, 400, {
          error: 'Scheduled send_time must use HH:MM or HH:MM:SS format.',
        });
      }
    }

    const provider: SmsProvider =
      body.provider === 'africastalking' ? 'africastalking' : 'brilio';

    if (provider === 'africastalking') {
      if (!isLiveAfricasTalkingConfigured()) {
        return jsonResponse(req, 503, {
          error:
            "AFRICASTALKING_API_KEY is not configured in Supabase Edge Function secrets. Add your Africa's Talking API key before sending live SMS.",
        });
      }
      if (sendPath !== 'direct') {
        return jsonResponse(req, 400, {
          error: "Africa's Talking gateway supports direct recipient sends (including school audiences and custom numbers).",
        });
      }
    } else if (!isLiveBrilioConfigured()) {
      return jsonResponse(req, 503, {
        error:
          'BRILIO_API_KEY is not configured in Supabase Edge Function secrets. Add your Brilio API key in project secrets before sending live SMS.',
      });
    }

    const batchIds: number[] = [];
    const transactionIds: string[] = [];
    let totalCostKes = 0;
    let totalRecipients = 0;
    let batchCount = 1;
    let campaignStatus: 'SENT' | 'SCHEDULED' | 'PARTIAL' | 'FAILED' = schedule ? 'SCHEDULED' : 'SENT';
    let lastError: string | null = null;
    const recipientLogs: Array<Record<string, unknown>> = [];
    let contactGroupId: string | null = null;

    if (sendPath === 'group') {
      contactGroupId = String(body.contactGroupId ?? '').trim();
      if (!contactGroupId) {
        return jsonResponse(req, 400, {
          error: 'contactGroupId is required when sendPath is group.',
        });
      }

      const res = await dispatchBrilioSendJson({
        send_path: 'group',
        sms_type: smsType,
        sender_id: senderId,
        message,
        ...(campaignName ? { campaign_name: campaignName } : {}),
        contact_group_id: contactGroupId,
        ...(schedule
          ? {
              schedule: true,
              date: scheduledDate,
              ...(scheduledTime ? { send_time: scheduledTime } : {}),
            }
          : {}),
      });

      batchIds.push(res.batch_id);
      transactionIds.push(res.transaction_id);
      totalCostKes = Number(res.cost_kes || 0);
      totalRecipients = res.total_recipients;
    } else if (sendPath === 'file_upload') {
      const csvContent = String(body.csvContent ?? '').trim();
      const csvFileName = String(body.csvFileName ?? 'recipients.csv').trim();
      if (!csvContent) {
        return jsonResponse(req, 400, { error: 'A CSV file with recipient phone numbers is required.' });
      }
      if (csvContent.length > 2_000_000) {
        return jsonResponse(req, 400, { error: 'CSV upload exceeds the 2 MB limit.' });
      }

      const res = await dispatchBrilioFileUpload({
        sms_type: smsType,
        sender_id: senderId,
        message,
        ...(campaignName ? { campaign_name: campaignName } : {}),
        csvContent,
        csvFileName,
        ...(schedule
          ? {
              schedule: true,
              date: scheduledDate,
              ...(scheduledTime ? { send_time: scheduledTime } : {}),
            }
          : {}),
      });

      batchIds.push(res.batch_id);
      transactionIds.push(res.transaction_id);
      totalCostKes = Number(res.cost_kes || 0);
      totalRecipients = res.total_recipients;
    } else {
      // direct send: supports pre-resolved custom/recipient list or server-side school audience
      const rawRecipients = Array.isArray(body.recipients) ? body.recipients : [];
      const deduplicated = new Map<string, ResolvedRecipient>();

      if (rawRecipients.length > 0) {
        for (const entry of rawRecipients) {
          if (typeof entry === 'string') {
            const phone = normalizeBrilioPhone(entry);
            if (!deduplicated.has(phone)) {
              deduplicated.set(phone, {
                phoneNumber: phone,
                recipientName: null,
                guardianId: null,
                studentId: null,
              });
            }
          } else if (entry && typeof entry === 'object') {
            const row = entry as Record<string, unknown>;
            const phone = normalizeBrilioPhone(String(row.phoneNumber ?? row.phone ?? ''));
            if (!deduplicated.has(phone)) {
              deduplicated.set(phone, {
                phoneNumber: phone,
                recipientName: row.recipientName ? String(row.recipientName) : null,
                guardianId: row.guardianId ? String(row.guardianId) : null,
                studentId: row.studentId ? String(row.studentId) : null,
              });
            }
          }
        }
      } else if (['ALL_GUARDIANS', 'CLASSROOM', 'GRADE_LEVEL', 'OVERDUE_FEES'].includes(audienceSource)) {
        const resolved = await resolveSchoolRecipients(service, requestedTenantId, {
          audienceSource,
          branchId,
          classroomId: body.classroomId ? String(body.classroomId) : null,
          gradeLevelId: body.gradeLevelId ? String(body.gradeLevelId) : null,
        });
        for (const r of resolved.recipients) {
          deduplicated.set(r.phoneNumber, r);
        }
      }

      const recipientList = Array.from(deduplicated.values());
      if (recipientList.length === 0) {
        return jsonResponse(req, 400, {
          error: 'No valid recipient phone numbers were found for this send.',
        });
      }

      // Brilio direct send_path accepts up to 50 numbers per HTTP request
      const chunks = chunkArray(recipientList, 50);
      batchCount = chunks.length;
      let succeededChunks = 0;
      let failedChunks = 0;

      for (let idx = 0; idx < chunks.length; idx += 1) {
        const chunk = chunks[idx];
        const batchLabel =
          chunks.length > 1 && campaignName ? `${campaignName} (${idx + 1}/${chunks.length})` : campaignName;

        try {
          const res =
            provider === 'africastalking'
              ? await dispatchAfricasTalkingSend({
                  to: chunk.map((r) => r.phoneNumber),
                  message,
                  from: senderId,
                  username:
                    typeof body.africastalkingUsername === 'string' &&
                    body.africastalkingUsername.trim()
                      ? body.africastalkingUsername.trim()
                      : undefined,
                })
              : await dispatchBrilioSendJson({
                  send_path: 'direct',
                  sms_type: smsType,
                  sender_id: senderId,
                  message,
                  ...(batchLabel ? { campaign_name: batchLabel } : {}),
                  recipients: chunk.map((r) => r.phoneNumber),
                  ...(schedule
                    ? {
                        schedule: true,
                        date: scheduledDate,
                        ...(scheduledTime ? { send_time: scheduledTime } : {}),
                      }
                    : {}),
                });

          succeededChunks += 1;
          batchIds.push(res.batch_id);
          transactionIds.push(res.transaction_id);
          totalCostKes += Number(res.cost_kes || 0);
          totalRecipients += res.total_recipients || chunk.length;

          for (const rec of chunk) {
            recipientLogs.push({
              tenant_id: requestedTenantId,
              guardian_id: rec.guardianId,
              student_id: rec.studentId,
              recipient_name: rec.recipientName,
              phone_number: rec.phoneNumber,
              batch_index: idx + 1,
              brilio_batch_id: res.batch_id,
              brilio_transaction_id: res.transaction_id,
              status: schedule ? 'SCHEDULED' : 'SENT',
            });
          }
        } catch (chunkErr) {
          failedChunks += 1;
          const errMsg = chunkErr instanceof Error ? chunkErr.message : 'Batch dispatch failed.';
          lastError = errMsg;
          for (const rec of chunk) {
            recipientLogs.push({
              tenant_id: requestedTenantId,
              guardian_id: rec.guardianId,
              student_id: rec.studentId,
              recipient_name: rec.recipientName,
              phone_number: rec.phoneNumber,
              batch_index: idx + 1,
              status: 'FAILED',
              error_message: errMsg,
            });
          }
        }
      }

      if (failedChunks > 0 && succeededChunks === 0) {
        campaignStatus = 'FAILED';
      } else if (failedChunks > 0) {
        campaignStatus = 'PARTIAL';
      }
    }

    const { data: campaign, error: insertErr } = await service
      .from('brilio_sms_campaigns')
      .insert({
        tenant_id: requestedTenantId,
        branch_id: branchId,
        actor_user_id: user.id,
        campaign_name: campaignName ?? null,
        audience_source: audienceSource,
        send_path: sendPath,
        sms_type: smsType,
        sender_id: senderId,
        message,
        contact_group_id: contactGroupId,
        scheduled: schedule,
        scheduled_date: schedule ? scheduledDate : null,
        scheduled_time: schedule && scheduledTime ? scheduledTime : null,
        total_recipients: totalRecipients,
        batch_count: batchCount,
        batch_ids: batchIds,
        transaction_ids: transactionIds,
        cost_kes: Number(totalCostKes.toFixed(2)),
        status: campaignStatus,
        provider_mode: 'LIVE',
        error_message: lastError,
        metadata: { provider },
      })
      .select('*')
      .single();

    if (insertErr || !campaign) {
      return jsonResponse(req, 500, {
        error: insertErr?.message || 'Unable to store Brilio SMS campaign record.',
      });
    }

    if (recipientLogs.length > 0) {
      const rows = recipientLogs.map((row) => ({ ...row, campaign_id: campaign.id }));
      await service.from('brilio_sms_recipients').insert(rows);
    }

    await service.from('audit_logs').insert({
      tenant_id: requestedTenantId,
      branch_id: branchId,
      actor_id: user.id,
      action: 'BRILIO_SMS_CAMPAIGN_SENT',
      entity_type: 'BrilioSmsCampaign',
      entity_id: campaign.id,
      new_values: {
        provider,
        campaign_name: campaignName ?? null,
        send_path: sendPath,
        sms_type: smsType,
        sender_id: senderId,
        total_recipients: totalRecipients,
        batch_count: batchCount,
        batch_ids: batchIds,
        cost_kes: Number(totalCostKes.toFixed(2)),
        status: campaignStatus,
      },
    });

    if (campaignStatus === 'FAILED') {
      return jsonResponse(req, 502, {
        error: lastError || 'SMS API rejected all recipient batches.',
        campaign,
      });
    }

    return jsonResponse(req, 200, {
      campaign: { ...campaign, provider },
      batchIds,
      transactionIds,
      totalRecipients,
      costKes: totalCostKes.toFixed(2),
      provider,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected Brilio SMS error.';
    const status = message.startsWith('UNAUTHORIZED')
      ? 401
      : message.startsWith('FORBIDDEN')
        ? 403
        : message.startsWith('INVALID_')
          ? 400
          : message.startsWith('RATE_LIMITED')
            ? 429
            : 500;
    return jsonResponse(req, status, { error: message });
  }
});

async function resolveSchoolRecipients(
  service: ReturnType<typeof import('../_shared/brilio.ts').createServiceClient>,
  tenantId: string,
  filter: {
    audienceSource: AudienceSource;
    branchId: string | null;
    classroomId: string | null;
    gradeLevelId: string | null;
  }
): Promise<{ recipients: ResolvedRecipient[]; skippedInvalidCount: number }> {
  const { data: students } = await service
    .from('students')
    .select('id, branch_id, first_name, last_name, status')
    .eq('tenant_id', tenantId)
    .in('status', ['ACTIVE', 'APPLICANT']);

  const studentRows = (students ?? []).filter(
    (s) => !filter.branchId || s.branch_id === filter.branchId
  );
  const scopedStudentIds = new Set(studentRows.map((s) => s.id));

  let filteredStudentIds: Set<string> = scopedStudentIds;

  if (filter.audienceSource === 'CLASSROOM' || filter.audienceSource === 'GRADE_LEVEL') {
    const { data: enrollments } = await service
      .from('enrollments')
      .select('student_id, classroom_id, grade_level_id, status')
      .eq('tenant_id', tenantId)
      .in('status', ['ACTIVE', 'PENDING']);

    const matched = new Set<string>();
    for (const enr of enrollments ?? []) {
      if (!scopedStudentIds.has(enr.student_id)) continue;
      if (filter.audienceSource === 'CLASSROOM' && filter.classroomId && enr.classroom_id !== filter.classroomId) {
        continue;
      }
      if (filter.audienceSource === 'GRADE_LEVEL' && filter.gradeLevelId && enr.grade_level_id !== filter.gradeLevelId) {
        continue;
      }
      matched.add(enr.student_id);
    }
    filteredStudentIds = matched;
  } else if (filter.audienceSource === 'OVERDUE_FEES') {
    const { data: invoices } = await service
      .from('invoices')
      .select('student_id, branch_id, status, total_amount, paid_amount')
      .eq('tenant_id', tenantId)
      .in('status', ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE']);

    const matched = new Set<string>();
    for (const inv of invoices ?? []) {
      if (filter.branchId && inv.branch_id !== filter.branchId) continue;
      const balance = Number(inv.total_amount ?? 0) - Number(inv.paid_amount ?? 0);
      if (balance > 0 && scopedStudentIds.has(inv.student_id)) {
        matched.add(inv.student_id);
      }
    }
    filteredStudentIds = matched;
  }

  const { data: links } = await service
    .from('guardian_students')
    .select('guardian_id, student_id, is_primary_communication, is_primary_fee_payer, access_revoked_at')
    .eq('tenant_id', tenantId)
    .is('access_revoked_at', null);

  const relevantLinks = (links ?? []).filter((l) => filteredStudentIds.has(l.student_id));
  const guardianIds = Array.from(new Set(relevantLinks.map((l) => l.guardian_id)));

  let guardians: Array<{ id: string; full_name: string | null; phone: string | null }> = [];
  if (guardianIds.length > 0) {
    const { data } = await service
      .from('guardians')
      .select('id, full_name, phone')
      .eq('tenant_id', tenantId)
      .in('id', guardianIds);
    guardians = data ?? [];
  } else if (filter.audienceSource === 'ALL_GUARDIANS' && !filter.branchId) {
    const { data } = await service
      .from('guardians')
      .select('id, full_name, phone')
      .eq('tenant_id', tenantId);
    guardians = data ?? [];
  }

  const linkByGuardian = new Map<string, { student_id: string; priority: number }>();
  for (const link of relevantLinks) {
    const priority = link.is_primary_communication ? 3 : link.is_primary_fee_payer ? 2 : 1;
    const prev = linkByGuardian.get(link.guardian_id);
    if (!prev || priority > prev.priority) {
      linkByGuardian.set(link.guardian_id, { student_id: link.student_id, priority });
    }
  }

  const deduplicated = new Map<string, ResolvedRecipient>();
  let skippedInvalidCount = 0;

  for (const g of guardians) {
    if (!g.phone) continue;
    try {
      const normalized = normalizeBrilioPhone(g.phone);
      if (!deduplicated.has(normalized)) {
        deduplicated.set(normalized, {
          phoneNumber: normalized,
          recipientName: g.full_name ?? null,
          guardianId: g.id,
          studentId: linkByGuardian.get(g.id)?.student_id ?? null,
        });
      }
    } catch {
      skippedInvalidCount += 1;
    }
  }

  return {
    recipients: Array.from(deduplicated.values()),
    skippedInvalidCount,
  };
}
