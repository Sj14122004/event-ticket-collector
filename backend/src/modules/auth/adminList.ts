import type { User, UserRepository } from './repositories'

/**
 * Accounts whose email is on the admin list (ADMIN_EMAILS) are admins. Checked at every sign-in,
 * so adding an email to the list takes effect the next time that person signs in.
 */
export async function withListedAdminRole(user: User, adminEmails: readonly string[], users: UserRepository): Promise<User> {
  if (user.role === 'admin' || !adminEmails.includes(user.email.toLowerCase())) return user
  await users.makeAdmin(user.id)
  return { ...user, role: 'admin' }
}
