import { ConsoleEmailSender } from '../../src/modules/auth/emailSender'

describe('ConsoleEmailSender', () => {
  it('prints the email so developers can open links without a mail server', async () => {
    const lines: string[] = []
    const sender = new ConsoleEmailSender((line) => lines.push(line))

    await sender.send({ to: 'asha@example.com', subject: 'Your link', text: 'Open https://encore.test/magic-link?token=abc' })

    const printed = lines.join('\n')
    expect(printed).toContain('asha@example.com')
    expect(printed).toContain('Your link')
    expect(printed).toContain('https://encore.test/magic-link?token=abc')
  })
})
