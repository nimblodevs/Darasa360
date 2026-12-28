import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoRequest, updateDemoRequest } from '@/lib/demo-requests';
import {
  decideSchoolApproval,
  issueRegistrationInvite,
  submitInviteRegistration,
} from '@/lib/school-approvals';
import { createLocalDataClient } from '@/lib/local-data-client';

describe('Demo Request -> Invite Acceptance -> School Approval -> School Directory Sync', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('shows approved invited school directly as ACTIVE with TRIALING subscription in school directory', async () => {
    const demo = createDemoRequest({
      firstName: 'Miriam',
      lastName: 'Oloo',
      email: 'miriam@savannahacademy.ac.ke',
      schoolName: 'Savannah Peak Academy',
      role: 'Principal',
    });

    updateDemoRequest(demo.id, { status: 'DEMO_SCHEDULED' });
    updateDemoRequest(demo.id, { status: 'CONTACTED' });
    updateDemoRequest(demo.id, { status: 'APPROVED', review_notes: 'Qualified school' });

    const { invite } = issueRegistrationInvite({
      demoRequestId: demo.id,
      actor: 'Amara Wanjiku',
      actorRole: 'PLATFORM_ADMIN',
    });

    const { approval } = submitInviteRegistration({
      token: invite.token,
      schoolName: 'Savannah Peak Academy',
      schoolType: 'MULTI_BRANCH',
      ownershipType: 'public',
      branchCount: 2,
      moeRegistrationNo: 'MOE/NBI/99441',
      schoolLevel: 'K-12 CBC',
      county: 'Nairobi',
      physicalAddress: 'Langata Road, Nairobi',
      adminName: 'Miriam Oloo',
      adminEmail: 'miriam@savannahacademy.ac.ke',
      officialPhone: '+254711223344',
      schoolEmail: 'office@savannahacademy.ac.ke',
      selectedModules: ['CORE_ACADEMICS', 'FINANCE_WALLETS'],
      documents: [
        {
          type: 'SCHOOL_REGISTRATION_CERT',
          label: 'MOE Certificate',
          fileName: 'MOE_Cert.png',
          fileUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
        },
        {
          type: 'REGISTRANT_AUTHORIZATION',
          label: 'Principal Authorization',
          fileName: 'Auth_Letter.png',
          fileUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
        },
      ],
      emailVerified: true,
      phoneVerified: true,
    });

    const localData = createLocalDataClient();

    // Before approval: should not appear in active directory yet
    const beforeRes = await localData.rpc('list_school_directory');
    const beforeList = (beforeRes.data ?? []) as Array<Record<string, unknown>>;
    expect(beforeList.some((entry) => entry.school_id === approval.tenant_id)).toBe(false);

    // Approve & provision
    const approved = decideSchoolApproval(approval.id, {
      decision: 'APPROVE',
      reviewerName: 'Amara Wanjiku',
      reviewerRole: 'PLATFORM_ADMIN',
      adminOverrideReason: 'Platform admin verified documents directly.',
    });
    expect(approved.status).toBe('PROVISIONED');

    // After approval: appears in school directory immediately as ACTIVE with TRIALING subscription
    const afterRes = await localData.rpc('list_school_directory');
    const afterList = (afterRes.data ?? []) as Array<Record<string, unknown>>;
    const synced = afterList.find((entry) => entry.school_id === approval.tenant_id);
    expect(synced).toBeDefined();
    expect(synced?.school_name).toBe('Savannah Peak Academy');
    expect(synced?.school_status).toBe('ACTIVE');
    expect(synced?.ownership_type).toBe('public');
    expect(synced?.subscription_status).toBe('TRIALING');
    expect(synced?.subscription_tier).toBe('MULTI_BRANCH_GROWTH');
    expect(synced?.branch_count).toBe(2);
    expect(synced?.trial_ends_at).toBeTruthy();

    // Switching school scopes tenant query to the newly approved school
    await localData.rpc('switch_school', { p_tenant_id: approval.tenant_id });
    const tenantRes = await localData
      .from('tenants')
      .select('id, name, status')
      .limit(1)
      .maybeSingle();
    expect(tenantRes.data).toMatchObject({
      id: approval.tenant_id,
      name: 'Savannah Peak Academy',
      status: 'ACTIVE',
    });
  });
});
