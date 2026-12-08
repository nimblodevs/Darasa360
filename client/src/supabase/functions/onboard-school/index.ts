import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ALL_MODULES = [
  'dashboard',
  'organization',
  'users',
  'roles',
  'curricula',
  'grade_levels',
  'calendar',
  'classrooms',
  'students',
  'enrollments',
  'cocurricular',
  'library',
  'timetable',
  'invoices',
  'finance',
  'communications',
  'boarding',
  'transport',
  'visitors',
  'audit',
];

const TENANT_STATUSES = ['ACTIVE', 'TRIAL', 'SUSPENDED', 'ARCHIVED'];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

interface BranchInput {
  name?: unknown;
  code?: unknown;
  timezone?: unknown;
  currency?: unknown;
  address?: unknown;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !serviceKey || !anonKey) {
    return json({ error: 'Server configuration is incomplete' }, 500);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return json({ error: 'Missing authorization header' }, 401);
  }

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: userData, error: userError } = await callerClient.auth.getUser();
  if (userError || !userData.user) {
    return json({ error: 'Unauthorized' }, 401);
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: callerProfile, error: profileError } = await admin
    .from('profiles')
    .select('is_platform_admin, is_active')
    .eq('id', userData.user.id)
    .maybeSingle();

  if (profileError) {
    return json({ error: profileError.message }, 500);
  }
  if (!callerProfile?.is_platform_admin || !callerProfile.is_active) {
    return json({ error: 'Only platform administrators can onboard a school' }, 403);
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return json({ error: 'Invalid request body' }, 400);
  }

  const school = (body.school ?? {}) as Record<string, unknown>;
  const adminInput = (body.admin ?? {}) as Record<string, unknown>;
  const rawBranches: BranchInput[] = Array.isArray(body.branches) ? body.branches : [];

  const name = String(school.name ?? '').trim();
  const slug = String(school.slug ?? '').trim().toLowerCase();
  const domain = String(school.domain ?? '').trim().toLowerCase() || null;
  const status = TENANT_STATUSES.includes(String(school.status)) ? String(school.status) : 'ACTIVE';
  const schoolType = school.school_type === 'MULTI_BRANCH' ? 'MULTI_BRANCH' : 'STANDALONE';

  if (!name) {
    return json({ error: 'School name is required' }, 400);
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return json({ error: 'Slug may only contain lowercase letters, numbers and hyphens' }, 400);
  }

  const rawSettings =
    school.settings && typeof school.settings === 'object' && !Array.isArray(school.settings)
      ? (school.settings as Record<string, unknown>)
      : {};

  const branches = rawBranches.map((branch) => {
    const rawAddr =
      branch?.address && typeof branch.address === 'object' && !Array.isArray(branch.address)
        ? (branch.address as Record<string, unknown>)
        : null;
    const sanitizedAddress = rawAddr
      ? Object.fromEntries(
          Object.entries(rawAddr)
            .filter(([, val]) => typeof val === 'string' && val.trim().length > 0)
            .map(([key, val]) => [key, String(val).trim()])
        )
      : null;

    return {
      name: String(branch?.name ?? '').trim(),
      code: String(branch?.code ?? '').trim().toUpperCase(),
      timezone: String(branch?.timezone ?? '').trim() || 'Africa/Nairobi',
      currency: String(branch?.currency ?? '').trim().toUpperCase() || 'KES',
      address: sanitizedAddress,
    };
  });

  if (branches.some((branch) => !branch.name || !branch.code)) {
    return json({ error: 'Every branch needs a name and a code' }, 400);
  }
  if (branches.some((branch) => !/^[A-Z]{3}$/.test(branch.currency))) {
    return json({ error: 'Branch currency must be a three-letter ISO code' }, 400);
  }
  if (new Set(branches.map((branch) => branch.code)).size !== branches.length) {
    return json({ error: 'Branch codes must be unique within the school' }, 400);
  }
  if (schoolType === 'STANDALONE' && branches.length !== 1) {
    return json({ error: 'A standalone school must have exactly one branch' }, 400);
  }
  if (schoolType === 'MULTI_BRANCH' && branches.length < 2) {
    return json({ error: 'A multi-branch school needs at least two branches' }, 400);
  }

  const firstName = String(adminInput.first_name ?? '').trim();
  const lastName = String(adminInput.last_name ?? '').trim();
  const email = String(adminInput.email ?? '').trim().toLowerCase();
  const password = String(adminInput.password ?? '');

  if (!firstName || !lastName) {
    return json({ error: 'Administrator first and last name are required' }, 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: 'A valid administrator email is required' }, 400);
  }
  if (password.length < 8) {
    return json({ error: 'Password must be at least 8 characters long' }, 400);
  }

  const { data: existingSlug, error: slugError } = await admin
    .from('tenants')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();
  if (slugError) {
    return json({ error: slugError.message }, 500);
  }
  if (existingSlug) {
    return json({ error: 'That school slug is already taken' }, 409);
  }

  const { data: tenant, error: tenantError } = await admin
    .from('tenants')
    .insert({
      name,
      slug,
      domain,
      status,
      school_type: schoolType,
      settings: {
        ...rawSettings,
        onboarded_at: new Date().toISOString(),
        onboarded_by: userData.user.id,
      },
    })
    .select('id')
    .single();

  if (tenantError || !tenant) {
    return json({ error: tenantError?.message ?? 'Could not create the school' }, 500);
  }

  const tenantId = tenant.id as string;
  let createdUserId: string | null = null;

  try {
    const { error: branchError } = await admin.from('branches').insert(
      branches.map((branch) => ({
        tenant_id: tenantId,
        name: branch.name,
        code: branch.code,
        timezone: branch.timezone,
        currency: branch.currency,
        address: branch.address,
        is_active: true,
      }))
    );
    if (branchError) throw new Error(branchError.message);

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { first_name: firstName, last_name: lastName },
    });
    if (createError || !created.user) {
      throw new Error(createError?.message ?? 'Unable to create the administrator account');
    }
    createdUserId = created.user.id;

    const { error: profileUpdateError } = await admin
      .from('profiles')
      .update({
        first_name: firstName,
        last_name: lastName,
        tenant_id: tenantId,
        role: 'admin',
        is_active: true,
      })
      .eq('id', createdUserId);
    if (profileUpdateError) throw new Error(profileUpdateError.message);

    const { data: role, error: roleError } = await admin
      .from('roles')
      .insert({
        tenant_id: tenantId,
        name: 'School Administrator',
        scope_level: 'TENANT',
        permissions: ALL_MODULES,
        is_system: true,
      })
      .select('id')
      .single();
    if (roleError || !role) {
      throw new Error(roleError?.message ?? 'Could not create the administrator role');
    }

    const { error: assignmentError } = await admin.from('user_branch_roles').insert({
      tenant_id: tenantId,
      user_id: createdUserId,
      role_id: role.id,
      branch_id: null,
    });
    if (assignmentError) throw new Error(assignmentError.message);

    return json({
      tenant_id: tenantId,
      tenant_name: name,
      slug,
      school_type: schoolType,
      branch_count: branches.length,
      admin_email: email,
    });
  } catch (error) {
    if (createdUserId) {
      await admin.auth.admin.deleteUser(createdUserId);
    }
    await admin.from('user_branch_roles').delete().eq('tenant_id', tenantId);
    await admin.from('roles').delete().eq('tenant_id', tenantId);
    await admin.from('branches').delete().eq('tenant_id', tenantId);
    await admin.from('tenants').delete().eq('id', tenantId);
    return json(
      { error: error instanceof Error ? error.message : 'Onboarding failed' },
      400
    );
  }
});