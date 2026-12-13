export interface EmailMessage {
  to: string
  subject: string
  text: string
}

export interface EmailSender {
  send(message: EmailMessage): Promise<void>
}

/**
 * Prints emails to the server log instead of sending them, so magic links and reset links
 * can be used locally without a mail server. Swap for an SMTP or API-based sender in production.
 */
export class ConsoleEmailSender implements EmailSender {
  private readonly log: (line: string) => void

  constructor(log: (line: string) => void = console.info) {
    this.log = log
  }

  async send({ to, subject, text }: EmailMessage): Promise<void> {
    this.log(['--- Email (not sent: console sender) ---', `To: ${to}`, `Subject: ${subject}`, '', text, '---'].join('\n'))
  }
}
