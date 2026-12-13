import { createTransport, type Transporter } from 'nodemailer'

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
 * can be used locally without a mail server. Used when no SMTP login is configured.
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

export interface SmtpSettings {
  host: string
  port: number
  user: string
  pass: string
  from: string
}

/** Sends real email over SMTP (Gmail by default: smtp.gmail.com, port 465, an app password). */
export class SmtpEmailSender implements EmailSender {
  private readonly from: string
  private readonly transporter: Transporter

  constructor(from: string, transporter: Transporter) {
    this.from = from
    this.transporter = transporter
  }

  static connect({ host, port, user, pass, from }: SmtpSettings): SmtpEmailSender {
    // Port 465 speaks TLS from the start; other ports (587) upgrade with STARTTLS.
    const transporter = createTransport({ host, port, secure: port === 465, auth: { user, pass }, connectionTimeout: 10_000 })
    return new SmtpEmailSender(from, transporter)
  }

  async send({ to, subject, text }: EmailMessage): Promise<void> {
    await this.transporter.sendMail({ from: this.from, to, subject, text })
  }
}
