import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter;
  private fromName: string;
  private fromEmail: string;
  private frontendUrl?: string;

  constructor(private cfg: ConfigService) {
    this.transporter = nodemailer.createTransport({
      host: this.cfg.get<string>('BREVO_SMTP_HOST'),
      port: Number(this.cfg.get<number>('BREVO_SMTP_PORT') || 587),
      secure: false, // STARTTLS
      auth: {
        user: this.cfg.get<string>('BREVO_SMTP_USER'),
        pass: this.cfg.get<string>('BREVO_SMTP_PASS'),
      },
    });

    this.fromName = this.cfg.get<string>('BREVO_SENDER_NAME') || 'Domingapp';
    this.fromEmail = this.cfg.get<string>('BREVO_SENDER_EMAIL')!;
    this.frontendUrl = this.cfg.get<string>('FRONTEND_URL') || undefined;
  }

  async sendPasswordResetCode(to: string, code: string, ttlMin = 10) {
    const resetLink = this.frontendUrl
      ? `${this.frontendUrl}/reset-password?email=${encodeURIComponent(to)}&code=${encodeURIComponent(code)}`
      : undefined;

    const subject = 'Instrucciones para restablecer tu contraseña';
    const textLines = [
      'Hola,',
      'Recibimos una solicitud para restablecer tu contraseña.',
      `Tu código es: ${code}`,
      `Este código vence en ${ttlMin} minutos.`,
      resetLink ? `También puedes usar este enlace: ${resetLink}` : '',
      'Si no solicitaste este cambio, ignora este mensaje.',
      '— Equipo Domingapp',
    ].filter(Boolean);

    const html = `
      <p>Hola,</p>
      <p>Recibimos una solicitud para restablecer tu contraseña.</p>
      <p><b>Código:</b> <span style="font-size:18px;letter-spacing:2px">${code}</span></p>
      <p>El código vence en ${ttlMin} minutos.</p>
      ${resetLink ? `<p><a href="${resetLink}">Restablecer contraseña</a></p>` : ''}
      <p>Si no fuiste tú, ignora este mensaje.</p>
      <p>— Equipo Domingapp</p>
    `;

    await this.transporter.sendMail({
      from: `"${this.fromName}" <${this.fromEmail}>`,
      to,
      subject,
      text: textLines.join('\n'),
      html,
      headers: { 'X-Entity-Ref-ID': Date.now().toString() },
    });

    this.logger.log(`Password reset email sent to ${to}`);
  }

  async sendVerificationCode(to: string, code: string, ttlMin = 10) {
    const subject = 'Verifica tu cuenta';
    const html = `
      <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
        <h2>Verifica tu cuenta</h2>
        <p>Tu código es:</p>
        <div style="font-size:28px;font-weight:700;letter-spacing:4px">${code}</div>
        <p>Este código expira en <b>${ttlMin} minutos</b>.</p>
        <p>Si no solicitaste este código, puedes ignorar este correo.</p>
      </div>
    `;
    const text = `Tu código de verificación es ${code}. Expira en ${ttlMin} minutos.`;

    await this.transporter.sendMail({
      from: `"${this.fromName}" <${this.fromEmail}>`,
      to,
      subject,
      text,
      html,
      headers: { 'X-Entity-Ref-ID': Date.now().toString() },
    });

    this.logger.log(`Verification email sent to ${to}`);
  }
}
