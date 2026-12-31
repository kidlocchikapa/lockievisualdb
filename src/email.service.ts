import { Injectable, Logger, Optional } from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';
import { ConfigService } from '@nestjs/config';
import { Booking } from './entities/bookings.entity';
import { Contact } from './entities/contact.entity';
import { join } from 'path';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly logoPath = join(__dirname, '..', 'assets', 'LogoImage.png');

  constructor(
    @Optional() private readonly mailerService: MailerService,
    private readonly configService: ConfigService,
  ) {}

  private brand() {
    return {
      ink: '#111318',
      paper: '#F6F7F9',
      blue: '#2F6BFF',
      muted: '#5B6472',
      line: '#E6E8EC',
      white: '#FFFFFF',
    };
  }

  private appUrl(): string {
    return this.configService.get('FRONTEND_URL') || this.configService.get('APP_URL') || 'https://lockievisuals.me';
  }

  private getEmailHeader(): string {
    const b = this.brand();
    return `
      <div style="padding:28px 32px 20px 32px; border-bottom:1px solid ${b.line}; background:${b.white};">
        <img src="cid:lockie_logo" alt="Lockie Visuals" style="width:150px; height:auto; display:block;" />
      </div>
    `;
  }

  private getEmailFooter(): string {
    const b = this.brand();
    const url = this.appUrl();
    return `
      <div style="padding:24px 32px 30px 32px; background:${b.paper}; border-top:1px solid ${b.line};">
        <p style="margin:0 0 10px 0; font-size:13px; line-height:1.7; color:${b.muted};">
          Need help? Just reply to this email or reach us at
          <a href="mailto:infoatlockievisuals@gmail.com" style="color:${b.blue}; text-decoration:none;">infoatlockievisuals@gmail.com</a>.
        </p>
        <p style="margin:0 0 6px 0; font-size:13px; line-height:1.7; color:${b.muted};">
          <a href="${url}" style="color:${b.ink}; text-decoration:none; font-weight:600;">Lockie Visuals</a>
          <span style="color:#A0A7B2;">&nbsp;•&nbsp;</span>
          <span>Blantyre, Malawi</span>
        </p>
        <p style="margin:0; font-size:12px; line-height:1.7; color:#8A909A;">&copy; ${new Date().getFullYear()} Lockie Visuals. All rights reserved.</p>
      </div>
    `;
  }

  private getActionButton(text: string, url: string): string {
    const b = this.brand();
    return `
      <div style="margin:28px 0 8px 0;">
        <a href="${url}"
           style="background:${b.ink}; color:${b.white}; padding:14px 24px; text-decoration:none; display:inline-block; border-radius:10px; font-weight:600; font-size:14px; letter-spacing:0.01em;">
          ${text}
        </a>
      </div>
    `;
  }

  private wrap(content: string, preheader = ''): string {
    const b = this.brand();
    return `
      <div style="margin:0; padding:24px 12px; background:${b.paper}; font-family:'Segoe UI', Arial, sans-serif; color:${b.ink};">
        <div style="display:none; max-height:0; overflow:hidden; opacity:0; color:transparent;">${preheader}</div>
        <div style="max-width:640px; margin:0 auto; background:${b.white}; border:1px solid ${b.line}; border-radius:16px; overflow:hidden;">
          ${this.getEmailHeader()}
          <div style="padding:32px;">
            ${content}
          </div>
          ${this.getEmailFooter()}
        </div>
      </div>
    `;
  }

  private note(label: string, value: string): string {
    const b = this.brand();
    return `
      <div style="margin-bottom:14px;">
        <div style="font-size:12px; font-weight:600; letter-spacing:0.08em; text-transform:uppercase; color:#7A8492; margin-bottom:4px;">${label}</div>
        <div style="font-size:15px; line-height:1.7; color:${b.ink};">${value}</div>
      </div>
    `;
  }

  private async sendEmail(options: {
    to: string;
    subject: string;
    html: string;
  }): Promise<void> {
    if (!this.mailerService) {
      this.logger.warn('Mailer service unavailable; skipping email send.');
      return;
    }
    const host = this.configService.get<string>('SMTP_HOST');
    const user = this.configService.get<string>('EMAIL_USER');
    const pass = this.configService.get<string>('EMAIL_PASSWORD');
    if (!host || !user || !pass) {
      this.logger.warn(`SMTP not configured (missing SMTP_HOST/EMAIL_USER/EMAIL_PASSWORD); skipping email "${options.subject}" to ${options.to}.`);
      return;
    }
    try {
      await this.mailerService.sendMail({
        ...options,
        from: `"Lockie Visuals" <${user}>`,
        attachments: [
          {
            filename: 'logo.png',
            path: this.logoPath,
            cid: 'lockie_logo',
            contentDisposition: 'inline',
          },
        ],
      });
      this.logger.log(`Email sent successfully to ${options.to}`);
    } catch (error) {
      this.logger.error(`Failed to send email to ${options.to}:`, error);
    }
  }

  async sendContactNotification(contact: Contact): Promise<void> {
    const adminEmail = this.configService.get('ADMIN_EMAIL') || this.configService.get('EMAIL_USER') || 'kidloc24chikapa@gmail.com';
    const b = this.brand();
    await this.sendEmail({
      to: adminEmail,
      subject: 'New contact message - Lockie Visuals',
      html: this.wrap(`
        <p style="margin:0 0 8px 0; font-size:13px; font-weight:600; letter-spacing:0.12em; text-transform:uppercase; color:${b.blue};">New message</p>
        <h2 style="margin:0 0 12px 0; font-size:28px; line-height:1.2; letter-spacing:-0.02em; color:${b.ink};">You have a new contact message.</h2>
        <p style="margin:0 0 24px 0; font-size:16px; line-height:1.75; color:${b.muted};">Someone reached out through the website. Here are the details.</p>
        <div style="background:${b.paper}; border:1px solid ${b.line}; border-radius:12px; padding:22px;">
          ${this.note('From', `${contact.name} (${contact.email})`)}
          ${this.note('Subject', contact.subject || '—')}
          ${this.note('Message', `<span style="white-space:pre-wrap;">${contact.message}</span>`)}
          ${this.note('Sent at', new Date(contact.createdAt).toLocaleString())}
        </div>
      `, 'New contact message received on Lockie Visuals.'),
    });
  }

  async sendContactAutoReply(contact: Contact): Promise<void> {
    if (!contact.email) return;
    const b = this.brand();
    const firstName = (contact.name || '').trim().split(/\s+/)[0] || 'there';
    await this.sendEmail({
      to: contact.email,
      subject: "We've received your message - Lockie Visuals",
      html: this.wrap(`
        <p style="margin:0 0 8px 0; font-size:13px; font-weight:600; letter-spacing:0.12em; text-transform:uppercase; color:${b.blue};">Message received</p>
        <h2 style="margin:0 0 12px 0; font-size:28px; line-height:1.2; letter-spacing:-0.02em; color:${b.ink};">Thanks for reaching out, ${firstName}.</h2>
        <p style="margin:0 0 16px 0; font-size:16px; line-height:1.75; color:${b.muted};">We’ve received your message and we’re glad you got in touch. Our team will review it and get back to you within 24 hours.</p>
        <p style="margin:0 0 24px 0; font-size:16px; line-height:1.75; color:${b.muted};">If you have anything else to add, feel free to reply to this email.</p>
        <div style="background:${b.paper}; border:1px solid ${b.line}; border-radius:12px; padding:22px;">
          ${this.note('Subject', contact.subject || 'Inquiry')}
          ${this.note('Your message', `<span style="white-space:pre-wrap;">${contact.message}</span>`)}
        </div>
        <p style="margin:24px 0 0 0; font-size:15px; line-height:1.75; color:${b.muted};">Warm regards,<br><strong style="color:${b.ink};">The Lockie Visuals team</strong></p>
      `, "Thanks for reaching out — we've received your message."),
    });
  }

  async sendBookingNotification(booking: Booking): Promise<void> {
    const appUrl = this.appUrl();
    const confirmUrl = `${appUrl}/admin/bookings/${booking.id}/confirm`;
    const rejectUrl = `${appUrl}/admin/bookings/${booking.id}/cancel`;
    const adminEmail = this.configService.get('ADMIN_EMAIL') || this.configService.get('EMAIL_USER') || 'kidloc24chikapa@gmail.com';
    const b = this.brand();

    await this.sendEmail({
      to: adminEmail,
      subject: 'New project request - Lockie Visuals',
      html: this.wrap(`
        <p style="margin:0 0 8px 0; font-size:13px; font-weight:600; letter-spacing:0.12em; text-transform:uppercase; color:${b.blue};">New request</p>
        <h2 style="margin:0 0 12px 0; font-size:28px; line-height:1.2; letter-spacing:-0.02em; color:${b.ink};">A new project request came in.</h2>
        <p style="margin:0 0 24px 0; font-size:16px; line-height:1.75; color:${b.muted};">A client submitted a project/quote request and it’s ready for review.</p>
        <div style="background:${b.paper}; border:1px solid ${b.line}; border-radius:12px; padding:22px;">
          ${this.note('Service', booking.serviceName)}
          ${this.note('Client', booking.userEmail)}
          ${this.note('Reference', `#LV-${booking.id}`)}
          ${this.note('Total amount', `MWK ${Number(booking.totalAmount).toLocaleString()}`)}
        </div>
        <div style="margin-top:28px;">
          <a href="${confirmUrl}" style="background:${b.ink}; color:${b.white}; padding:13px 22px; text-decoration:none; display:inline-block; border-radius:10px; font-weight:600; font-size:14px; margin-right:10px;">Confirm request</a>
          <a href="${rejectUrl}" style="background:${b.white}; color:${b.ink}; padding:13px 22px; text-decoration:none; display:inline-block; border-radius:10px; font-weight:600; font-size:14px; border:1px solid ${b.line};">Decline</a>
        </div>
      `, 'A new project request is waiting for your review.'),
    });
  }

  async sendBookingReceivedAutoReply(booking: Booking): Promise<void> {
    if (!booking.userEmail) return;
    const b = this.brand();
    const dashboardUrl = `${this.appUrl()}/dashboard`;
    await this.sendEmail({
      to: booking.userEmail,
      subject: "We've received your project request - Lockie Visuals",
      html: this.wrap(`
        <p style="margin:0 0 8px 0; font-size:13px; font-weight:600; letter-spacing:0.12em; text-transform:uppercase; color:${b.blue};">Request received</p>
        <h2 style="margin:0 0 12px 0; font-size:28px; line-height:1.2; letter-spacing:-0.02em; color:${b.ink};">Thanks for your request.</h2>
        <p style="margin:0 0 16px 0; font-size:16px; line-height:1.75; color:${b.muted};">We’ve received your project request and we’re excited to take a look. Our team will review the details and get back to you with the next steps.</p>
        <p style="margin:0 0 24px 0; font-size:16px; line-height:1.75; color:${b.muted};">In the meantime, you can track the status from your dashboard.</p>
        <div style="background:${b.paper}; border:1px solid ${b.line}; border-radius:12px; padding:22px;">
          ${this.note('Service', booking.serviceName)}
          ${this.note('Reference', `#LV-${booking.id}`)}
          ${this.note('Status', 'Pending review')}
        </div>
        ${this.getActionButton('View dashboard', dashboardUrl)}
        <p style="margin:24px 0 0 0; font-size:15px; line-height:1.75; color:${b.muted};">Warm regards,<br><strong style="color:${b.ink};">The Lockie Visuals team</strong></p>
      `, "We've received your project request and will be in touch soon."),
    });
  }

  async sendBookingConfirmedNotification(booking: Booking): Promise<void> {
    const b = this.brand();
    const viewBookingUrl = `${this.appUrl()}/dashboard`;
    await this.sendEmail({
      to: booking.userEmail,
      subject: 'Your booking is confirmed - Lockie Visuals',
      html: this.wrap(`
        <p style="margin:0 0 8px 0; font-size:13px; font-weight:600; letter-spacing:0.12em; text-transform:uppercase; color:${b.blue};">Booking confirmed</p>
        <h2 style="margin:0 0 12px 0; font-size:28px; line-height:1.2; letter-spacing:-0.02em; color:${b.ink};">Great news — your booking is confirmed.</h2>
        <p style="margin:0 0 24px 0; font-size:16px; line-height:1.75; color:${b.muted};">We’ve confirmed your booking for <strong style="color:${b.ink};">${booking.serviceName}</strong>. We’re looking forward to working with you and bringing your vision to life.</p>
        <div style="background:${b.paper}; border:1px solid ${b.line}; border-radius:12px; padding:22px;">
          ${this.note('Service', booking.serviceName)}
          ${this.note('Reference', `#LV-${booking.id}`)}
          ${this.note('Status', 'Confirmed')}
        </div>
        ${this.getActionButton('View booking', viewBookingUrl)}
        <p style="margin:24px 0 0 0; font-size:15px; line-height:1.75; color:${b.muted};">Warm regards,<br><strong style="color:${b.ink};">The Lockie Visuals team</strong></p>
      `, 'Your booking has been confirmed.'),
    });
  }

  async sendServiceDeliveredNotification(booking: Booking): Promise<void> {
    const b = this.brand();
    const dashboardUrl = `${this.appUrl()}/dashboard`;
    await this.sendEmail({
      to: booking.userEmail,
      subject: 'Your project is ready - Lockie Visuals',
      html: this.wrap(`
        <p style="margin:0 0 8px 0; font-size:13px; font-weight:600; letter-spacing:0.12em; text-transform:uppercase; color:${b.blue};">Delivery complete</p>
        <h2 style="margin:0 0 12px 0; font-size:28px; line-height:1.2; letter-spacing:-0.02em; color:${b.ink};">Your project is ready.</h2>
        <p style="margin:0 0 24px 0; font-size:16px; line-height:1.75; color:${b.muted};">We’ve completed your <strong style="color:${b.ink};">${booking.serviceName}</strong> project. Thank you for trusting Lockie Visuals — we hope you love the result.</p>
        <div style="background:${b.paper}; border:1px solid ${b.line}; border-radius:12px; padding:22px;">
          ${this.note('Service', booking.serviceName)}
          ${this.note('Reference', `#LV-${booking.id}`)}
          ${this.note('Status', 'Delivered')}
        </div>
        ${this.getActionButton('View in dashboard', dashboardUrl)}
        <p style="margin:24px 0 0 0; font-size:15px; line-height:1.75; color:${b.muted};">If you need any adjustments or have questions, just reply to this email. We’re happy to help.<br><br>Warm regards,<br><strong style="color:${b.ink};">The Lockie Visuals team</strong></p>
      `, 'Your project is ready to view.'),
    });
  }

  async sendVerificationEmail(email: string, token: string): Promise<void> {
    const b = this.brand();
    const verificationUrl = `${this.appUrl()}/auth/verify-email?token=${token}`;
    await this.sendEmail({
      to: email,
      subject: 'Verify your email - Lockie Visuals',
      html: this.wrap(`
        <p style="margin:0 0 8px 0; font-size:13px; font-weight:600; letter-spacing:0.12em; text-transform:uppercase; color:${b.blue};">Welcome</p>
        <h2 style="margin:0 0 12px 0; font-size:28px; line-height:1.2; letter-spacing:-0.02em; color:${b.ink};">Welcome to Lockie Visuals.</h2>
        <p style="margin:0 0 24px 0; font-size:16px; line-height:1.75; color:${b.muted};">We’re happy to have you here. Please confirm your email address to activate your account and get started.</p>
        ${this.getActionButton('Verify email address', verificationUrl)}
        <p style="margin:20px 0 0 0; font-size:13px; line-height:1.7; color:#7A8492;">If the button doesn’t work, copy and paste this link into your browser:<br>
          <a href="${verificationUrl}" style="color:${b.blue}; word-break:break-all;">${verificationUrl}</a>
        </p>
        <p style="margin:16px 0 0 0; font-size:13px; line-height:1.7; color:#7A8492;">This link expires in 24 hours. If you didn’t create an account, you can safely ignore this email.</p>
      `, 'Please verify your email address to get started.'),
    });
  }

  async sendResetPasswordEmail(email: string, token: string): Promise<void> {
    const b = this.brand();
    const resetUrl = `${this.appUrl()}/reset-password?token=${token}`;
    await this.sendEmail({
      to: email,
      subject: 'Reset your password - Lockie Visuals',
      html: this.wrap(`
        <p style="margin:0 0 8px 0; font-size:13px; font-weight:600; letter-spacing:0.12em; text-transform:uppercase; color:${b.blue};">Password reset</p>
        <h2 style="margin:0 0 12px 0; font-size:28px; line-height:1.2; letter-spacing:-0.02em; color:${b.ink};">Reset your password.</h2>
        <p style="margin:0 0 24px 0; font-size:16px; line-height:1.75; color:${b.muted};">We received a request to reset your password. Use the button below to choose a new one.</p>
        ${this.getActionButton('Reset password', resetUrl)}
        <p style="margin:20px 0 0 0; font-size:13px; line-height:1.7; color:#7A8492;">This link expires in 1 hour. If you didn’t request this, you can safely ignore this email — your password won’t change.</p>
      `, 'Use this link to reset your password.'),
    });
  }

  async sendBookingUpdateNotification(booking: Booking): Promise<void> {
    const b = this.brand();
    const viewBookingUrl = `${this.appUrl()}/admin/bookings/${booking.id}/view`;
    await this.sendEmail({
      to: booking.userEmail,
      subject: 'Your booking was updated - Lockie Visuals',
      html: this.wrap(`
        <p style="margin:0 0 8px 0; font-size:13px; font-weight:600; letter-spacing:0.12em; text-transform:uppercase; color:${b.blue};">Booking update</p>
        <h2 style="margin:0 0 12px 0; font-size:28px; line-height:1.2; letter-spacing:-0.02em; color:${b.ink};">Your booking was updated.</h2>
        <p style="margin:0 0 24px 0; font-size:16px; line-height:1.75; color:${b.muted};">There’s been an update to your booking. Here are the latest details.</p>
        <div style="background:${b.paper}; border:1px solid ${b.line}; border-radius:12px; padding:22px;">
          ${this.note('Reference', `#LV-${booking.id}`)}
          ${this.note('Service', booking.serviceName)}
          ${this.note('Status', String(booking.status))}
        </div>
        ${this.getActionButton('View booking', viewBookingUrl)}
        <p style="margin:24px 0 0 0; font-size:15px; line-height:1.75; color:${b.muted};">If you have any questions, just reply to this email.<br><br>Warm regards,<br><strong style="color:${b.ink};">The Lockie Visuals team</strong></p>
      `, 'Your booking details have been updated.'),
    });
  }

  async sendBookingCancellationNotification(booking: Booking): Promise<void> {
    const b = this.brand();
    const viewBookingUrl = `${this.appUrl()}/admin/bookings/${booking.id}/view`;
    await this.sendEmail({
      to: booking.userEmail,
      subject: 'Your booking was cancelled - Lockie Visuals',
      html: this.wrap(`
        <p style="margin:0 0 8px 0; font-size:13px; font-weight:600; letter-spacing:0.12em; text-transform:uppercase; color:${b.blue};">Booking cancelled</p>
        <h2 style="margin:0 0 12px 0; font-size:28px; line-height:1.2; letter-spacing:-0.02em; color:${b.ink};">Your booking was cancelled.</h2>
        <p style="margin:0 0 24px 0; font-size:16px; line-height:1.75; color:${b.muted};">This is a confirmation that the booking below has been cancelled. If this wasn’t expected, please reply to this email and we’ll help.</p>
        <div style="background:${b.paper}; border:1px solid ${b.line}; border-radius:12px; padding:22px;">
          ${this.note('Reference', `#LV-${booking.id}`)}
          ${this.note('Service', booking.serviceName)}
          ${this.note('Cancelled on', new Date().toLocaleDateString())}
        </div>
        ${this.getActionButton('View booking details', viewBookingUrl)}
        <p style="margin:24px 0 0 0; font-size:15px; line-height:1.75; color:${b.muted};">We hope to work with you again soon.<br><br>Warm regards,<br><strong style="color:${b.ink};">The Lockie Visuals team</strong></p>
      `, 'Your booking has been cancelled.'),
    });
  }

  async sendFeedbackResponseEmail(email: string, content: string, response: string): Promise<void> {
    const b = this.brand();
    await this.sendEmail({
      to: email,
      subject: 'A reply to your feedback - Lockie Visuals',
      html: this.wrap(`
        <p style="margin:0 0 8px 0; font-size:13px; font-weight:600; letter-spacing:0.12em; text-transform:uppercase; color:${b.blue};">Feedback update</p>
        <h2 style="margin:0 0 12px 0; font-size:28px; line-height:1.2; letter-spacing:-0.02em; color:${b.ink};">We replied to your feedback.</h2>
        <p style="margin:0 0 24px 0; font-size:16px; line-height:1.75; color:${b.muted};">Thank you for sharing your thoughts with us. Here’s our response.</p>
        <div style="background:${b.paper}; border:1px solid ${b.line}; border-radius:12px; padding:22px; margin-bottom:16px;">
          ${this.note('Your message', `<span style="white-space:pre-wrap;">${content}</span>`)}
        </div>
        <div style="background:${b.white}; border:1px solid ${b.line}; border-left:4px solid ${b.blue}; border-radius:12px; padding:22px;">
          ${this.note('Our reply', `<span style="white-space:pre-wrap;">${response}</span>`)}
        </div>
        <p style="margin:24px 0 0 0; font-size:15px; line-height:1.75; color:${b.muted};">We appreciate you helping us improve.<br><br>Warm regards,<br><strong style="color:${b.ink};">The Lockie Visuals team</strong></p>
      `, 'Lockie Visuals replied to your feedback.'),
    });
  }
}
