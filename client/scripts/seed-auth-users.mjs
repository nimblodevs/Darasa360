import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import process from 'node:process';
import { createClient } from '@supabase/supabase-js';

for (const envFile of ['.env', '.env.local']) {
  try {
    process.loadEnvFile(resolve(process.cwd(), envFile));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

const schools = [
  { email: 'admin@riverside-intl.edu' },
  { email: 'admin@highland-academy.edu' },
  { email: 'admin@coastal-bay.edu' },
  { email: 'admin@summit-learning.edu' },
  { email: 'admin@lakeview-prep.edu' },
  { email: 'admin@cedar-grove.edu' },
  { email: 'admin@northgate-college.edu' },
  { email: 'admin@silverline-trust.edu' },
  { email: 'admin@maple-court.edu' },
  { email: 'admin@horizon-intl.edu' },
];

const platformAdminEmail = process.env.PLATFORM_ADMIN_EMAIL?.trim().toLowerCase();
const platformAdminPassword = process.env.PLATFORM_ADMIN_PASSWORD?.trim() || null;
const platformOnly = process.argv.includes('--platform-only');
const promotePlatformAdmin =
  process.argv.includes('--promote-platform-admin') ||
  process.env.PLATFORM_ADMIN_PROMOTE === 'true';
const syncPlatformAdmin =
  process.argv.includes('--sync-platform-admin') ||
  process.env.PLATFORM_ADMIN_SYNC === 'true';
const platformAdmin = platformAdminEmail
  ? {
      email: platformAdminEmail,
      firstName: process.env.PLATFORM_ADMIN_FIRST_NAME?.trim() || 'Platform',
      lastName: process.env.PLATFORM_ADMIN_LAST_NAME?.trim() || 'Administrator',
    }
  : null;

if (platformAdmin && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(platformAdmin.email)) {
  throw new Error('PLATFORM_ADMIN_EMAIL must be a valid email address.');
}
if (platformAdminPassword && platformAdminPassword.length < 8) {
  throw new Error('PLATFORM_ADMIN_PASSWORD must be at least 8 characters long.');
}
if (platformAdmin && schools.some((school) => school.email === platformAdmin.email)) {
  throw new Error('The platform admin email must be different from the school admin emails.');
}
if (platformOnly && !platformAdmin) {
  throw new Error('Set PLATFORM_ADMIN_EMAIL to create a platform admin.');
}

const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceRoleKey) {
  throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before running this script.');
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const { error: schemaError } = await supabase
  .from('profiles')
  .select('id, is_platform_admin')
  .limit(0);
if (schemaError) {
  throw new Error(
    `Hosted PostgREST cannot find public.profiles. Apply the profiles and school-schema migrations first. ` +
      `If they are already applied, refresh the schema cache with NOTIFY pgrst, 'reload schema'; ` +
      `then retry. Details: ${schemaError.message}`
  );
}

const credentialsPath = resolve(process.cwd(), 'seed-auth-credentials.local.json');
let credentials = {};

try {
  credentials = JSON.parse(await readFile(credentialsPath, 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const usersByEmail = new Map();
for (let page = 1; ; page += 1) {
  const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw new Error(`Could not list Auth users: ${error.message}`);
  for (const user of data.users) {
    if (user.email) usersByEmail.set(user.email.toLowerCase(), user);
  }
  if (data.users.length < 1000) break;
}

let retryPlatformAdminProfile = false;
if (platformAdmin && usersByEmail.has(platformAdmin.email)) {
  const existingUser = usersByEmail.get(platformAdmin.email);
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('is_platform_admin')
    .eq('id', existingUser.id)
    .maybeSingle();
  if (error) throw new Error(`Could not check the platform admin profile: ${error.message}`);
  if (!profile?.is_platform_admin) {
    if (
      !promotePlatformAdmin &&
      credentials[platformAdmin.email]?.status !== 'created_pending_profile'
    ) {
      throw new Error(
        `Auth user ${platformAdmin.email} already exists and is not a platform admin; rerun with --promote-platform-admin (or PLATFORM_ADMIN_PROMOTE=true) to grant super admin access.`
      );
    }
    retryPlatformAdminProfile = true;
  } else if (syncPlatformAdmin || platformAdminPassword) {
    retryPlatformAdminProfile = true;
  }
}

const schoolsToSeed = platformOnly ? [] : schools;
const toCreate = schoolsToSeed.filter((school) => !usersByEmail.has(school.email));
for (const school of toCreate) {
  if (!credentials[school.email]) {
    credentials[school.email] = {
      password: randomBytes(24).toString('hex'),
      status: 'pending',
    };
  }
}

const createPlatformAdmin = Boolean(platformAdmin && !usersByEmail.has(platformAdmin.email));
if (createPlatformAdmin && (!credentials[platformAdmin.email] || platformAdminPassword)) {
  credentials[platformAdmin.email] = {
    password: platformAdminPassword ?? randomBytes(24).toString('hex'),
    status: 'pending',
  };
}

if (toCreate.length > 0 || createPlatformAdmin) {
  await writeFile(credentialsPath, `${JSON.stringify(credentials, null, 2)}\n`, { mode: 0o600 });
}

for (const school of schoolsToSeed) {
  if (usersByEmail.has(school.email)) {
    console.log(`Already exists; leaving Auth credentials unchanged: ${school.email}`);
    continue;
  }

  const { error } = await supabase.auth.admin.createUser({
    email: school.email,
    password: credentials[school.email].password,
    email_confirm: true,
    user_metadata: { first_name: 'School', last_name: 'Administrator' },
  });
  if (error) throw new Error(`Could not create ${school.email}: ${error.message}`);

  credentials[school.email].status = 'created';
  await writeFile(credentialsPath, `${JSON.stringify(credentials, null, 2)}\n`, { mode: 0o600 });
  console.log(`Created confirmed Auth user: ${school.email}`);
}

if (createPlatformAdmin || retryPlatformAdminProfile) {
  let platformAdminUserId;
  if (createPlatformAdmin) {
    const { data, error } = await supabase.auth.admin.createUser({
      email: platformAdmin.email,
      password: credentials[platformAdmin.email].password,
      email_confirm: true,
      user_metadata: {
        first_name: platformAdmin.firstName,
        last_name: platformAdmin.lastName,
      },
    });
    if (error || !data.user) {
      throw new Error(`Could not create platform admin ${platformAdmin.email}: ${error?.message}`);
    }
    platformAdminUserId = data.user.id;

    credentials[platformAdmin.email].status = 'created_pending_profile';
    await writeFile(credentialsPath, `${JSON.stringify(credentials, null, 2)}\n`, { mode: 0o600 });
  } else {
    platformAdminUserId = usersByEmail.get(platformAdmin.email).id;
    if (platformAdminPassword) {
      const { error: pwdError } = await supabase.auth.admin.updateUserById(platformAdminUserId, {
        password: platformAdminPassword,
        email_confirm: true,
        user_metadata: {
          first_name: platformAdmin.firstName,
          last_name: platformAdmin.lastName,
        },
      });
      if (pwdError) {
        throw new Error(`Could not update password for ${platformAdmin.email}: ${pwdError.message}`);
      }
      credentials[platformAdmin.email] = {
        password: platformAdminPassword,
        status: 'updated',
      };
      await writeFile(credentialsPath, `${JSON.stringify(credentials, null, 2)}\n`, { mode: 0o600 });
    }
  }

  const { error: profileError } = await supabase
    .from('profiles')
    .update({
      first_name: platformAdmin.firstName,
      last_name: platformAdmin.lastName,
      role: 'admin',
      is_platform_admin: true,
      is_active: true,
    })
    .eq('id', platformAdminUserId);
  if (profileError) {
    throw new Error(
      `Created ${platformAdmin.email}, but could not grant platform access: ${profileError.message}`
    );
  }

  credentials[platformAdmin.email] = {
    ...(credentials[platformAdmin.email] ?? {}),
    status: createPlatformAdmin ? 'created' : 'synced',
  };
  await writeFile(credentialsPath, `${JSON.stringify(credentials, null, 2)}\n`, { mode: 0o600 });
  console.log(
    createPlatformAdmin
      ? `Created confirmed platform admin: ${platformAdmin.email}`
      : `Synced platform super admin profile: ${platformAdmin.email}`
  );
} else if (platformAdmin) {
  console.log(`Already a platform admin; leaving account unchanged: ${platformAdmin.email}`);
}

if (toCreate.length > 0 || createPlatformAdmin || (platformAdminPassword && retryPlatformAdminProfile)) {
  console.log(`Credentials are stored locally in ${credentialsPath}. Keep that file private.`);
}
