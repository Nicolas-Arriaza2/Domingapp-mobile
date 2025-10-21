// src/notifications/senders/twilio-sms.service.ts
import { Injectable, Logger } from '@nestjs/common';
// Usa la clase Twilio directamente (evita default import)
import { Twilio } from 'twilio';
import type { MessageListInstanceCreateOptions } from 'twilio/lib/rest/api/v2010/account/message';

@Injectable()
export class TwilioSmsService {
  private readonly logger = new Logger(TwilioSmsService.name);
  private readonly client: Twilio;
  private readonly fromNumber?: string;
  private readonly messagingServiceSid?: string;
  private readonly enabled: boolean;

  constructor() {
    const sid = process.env.TWILIO_ACCOUNT_SID || '';
    const token = process.env.TWILIO_AUTH_TOKEN || '';
    this.enabled = !!(sid && token);

    if (!this.enabled) {
      this.logger.warn(
        'TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN no configurados. El envío de SMS quedará deshabilitado.',
      );
    }

    // Instanciar con la clase Twilio
    this.client = new Twilio(sid, token);

    this.fromNumber = process.env.TWILIO_FROM_NUMBER;
    this.messagingServiceSid = process.env.TWILIO_MESSAGING_SERVICE_SID;
  }

  /**
   * Envía un SMS. `to` debe estar en formato E.164 (+569XXXXXXXX).
   * Devuelve el SID del mensaje o null si falló / está deshabilitado.
   */
  async send(to: string, body: string): Promise<string | null> {
    try {
      if (!this.enabled) {
        this.logger.warn(`Twilio deshabilitado, no se envía SMS a ${to}`);
        return null;
      }

      const params: MessageListInstanceCreateOptions = {
        to,
        body,
      };

      if (this.messagingServiceSid) {
        params.messagingServiceSid = this.messagingServiceSid;
      } else if (this.fromNumber) {
        params.from = this.fromNumber;
      } else {
        this.logger.error(
          'Config Twilio inválida: define TWILIO_MESSAGING_SERVICE_SID o TWILIO_FROM_NUMBER',
        );
        return null;
      }

      const msg = await this.client.messages.create(params);
      this.logger.log(`SMS sent id=${msg.sid} to=${to}`);
      return msg.sid;
    } catch (err) {
      this.logger.error(`Twilio send error: ${(err as Error).message}`);
      return null;
    }
  }
}
