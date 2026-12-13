import { createTransport, type Transport } from 'nodemailer'
import { SmtpEmailSender } from '../../src/modules/auth/emailSender'

/** A nodemailer transport that keeps each message instead of sending it. */
function recordingTransport() {
  const sent: { from: unknown; to: unknown; subject: unknown; text: unknown }[] = []
  const transport: Transport = {
    name: 'recording',
    version: '1',
    send(mail, done) {
      const { from, to, subject, text } = mail.data
      sent.push({ from, to, subject, text })
      done(null, { envelope: { from: '', to: [] }, messageId: 'test' })
    },
  }
  return { sent, transporter: createTransport(transport) }
}

describe('SmtpEmailSender', () => {
  it('sends the email from the configured address', async () => {
    const { sent, transporter } = recordingTransport()
    const sender = new SmtpEmailSender('Encore <encore.tickets@gmail.com>', transporter)

    await sender.send({ to: 'asha@example.com', subject: 'Your login link', text: 'Open https://encore.test/magic-link?token=abc' })

    expect(sent).toEqual([
      { from: 'Encore <encore.tickets@gmail.com>', to: 'asha@example.com', subject: 'Your login link', text: 'Open https://encore.test/magic-link?token=abc' },
    ])
  })

  it('passes on a failure to send', async () => {
    const transporter = createTransport({
      name: 'broken',
      version: '1',
      send: (_mail, done) => done(new Error('Invalid login'), undefined as never),
    } satisfies Transport)
    const sender = new SmtpEmailSender('Encore <encore.tickets@gmail.com>', transporter)

    await expect(sender.send({ to: 'asha@example.com', subject: 'x', text: 'y' })).rejects.toThrow('Invalid login')
  })
})
