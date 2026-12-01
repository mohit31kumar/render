import { randomBytes, scryptSync } from 'node:crypto'
import { createInterface } from 'node:readline/promises'

const rl = createInterface({ input: process.stdin, output: process.stdout })
try {
  const password = await rl.question('Admin password (input visible): ')
  if (password.length < 14) throw new Error('Use at least 14 characters')
  const salt = randomBytes(24)
  const hash = scryptSync(password, salt, 64)
  console.log('\nSet this as ADMIN_PASSWORD_HASH in the Render backend environment:\n')
  console.log(`scrypt$${salt.toString('base64url')}$${hash.toString('base64url')}`)
} finally {
  rl.close()
}
