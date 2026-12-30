// These were committed to the public repository, so anyone can sign tokens with them.
const PUBLISHED_SECRETS = [
  'guardrails_super_secret_jwt_key_2026',
  '3e72eb2e8e1294d10b7ecf80f470503f7f0d42ad30c86a42135d089e'
];

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not set');
  }
  if (PUBLISHED_SECRETS.includes(secret)) {
    throw new Error('JWT_SECRET is a value that was published in the repository. Generate a new one.');
  }
  return secret;
}
