import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

interface Assignment {
  role_id: string;
  branch_id: string | null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader.startsWith('Bearer ')) {
      return json({ error: 'Missing authorization header' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    if (!supabaseUrl || !serviceKey || !anonKey) {
      return json({ error: 'Server configuration is incomplete' }, 500);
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
      .select('role, tenant_id, active_tenant_id, is_platform_admin, is_active')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (profileError) {
      return json({ error: profileError.message }, 500);
    }
    const tenantId = callerProfile?.is_platform_admin
      ? (callerProfile.active_tenant_id ?? callerProfile.tenant_id)
      : callerProfile?.tenant_id;
    if (
      !callerProfile ||
      (!callerProfile.is_platform_admin && callerProfile.role !== 'admin') ||
      !callerProfile.is_active ||
      !tenantId
    ) {
      return json({ error: 'Only tenant administrators can create staff accounts' }, 403);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return json({ error: 'Invalid request body' }, 400);
    }

    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    const firstName = String(body.first_name ?? '').trim();
    const lastName = String(body.last_name ?? '').trim();
    const isActive = body.is_active !== false;
    const assignments: Assignment[] = Array.isArray(body.assignments) ? body.assignments : [];

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: 'A valid email address is required' }, 400);
    }
    if (password.length < 8) {
      return json({ error: 'Password must be at least 8 characters long' }, 400);
    }
    if (!firstName || !lastName) {
      return json({ error: 'First and last name are required' }, 400);
    }

    const payload = assignments
      .filter((a) => a && typeof a.role_id === 'string' && a.role_id.trim().length > 0)
      .map((a) => ({
        tenant_id: tenantId,
        role_id: a.role_id.trim(),
        branch_id:
          typeof a.branch_id === 'string' && a.branch_id.trim().length > 0
            ? a.branch_id.trim()
            : null,
      }));

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { first_name: firstName, last_name: lastName },
    });

    if (createError || !created.user) {
      return json({ error: createError?.message ?? 'Unable to create the account' }, 400);
    }

    const createdUserId = created.user.id;

    const { error: updateError } = await admin
      .from('profiles')
      .update({
        first_name: firstName,
        last_name: lastName,
        is_active: isActive,
        tenant_id: tenantId,
      })
      .eq('id', createdUserId);

    if (updateError) {
      await admin.auth.admin.deleteUser(createdUserId);
      return json({ error: updateError.message }, 500);
    }

    if (payload.length > 0) {
      const { error: assignError } = await admin.from('user_branch_roles').insert(
        payload.map((entry) => ({
          ...entry,
          user_id: createdUserId,
        }))
      );
      if (assignError) {
        await admin.auth.admin.deleteUser(createdUserId);
        return json({ error: assignError.message }, 400);
      }
    }

    return json({ id: createdUserId });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected server error';
    return json({ error: message }, 500);
  }
});