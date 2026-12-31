// src/contact/contact.service.ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Contact } from '../entities/contact.entity';
import { CreateContactDto } from '../dto/create-contact.dto';
import { EmailService } from '../email.service';

@Injectable()
export class ContactService {
  constructor(
    @InjectRepository(Contact)
    private contactRepository: Repository<Contact>,
    private emailService: EmailService,
  ) { }

  async create(createContactDto: CreateContactDto): Promise<Contact> {
    const contact = this.contactRepository.create(createContactDto);
    await this.contactRepository.save(contact);
    try {
      await this.emailService.sendContactNotification(contact);
    } catch (error) {
      // Do not block saving the message if email delivery fails.
      console.error('Failed to send contact admin notification:', error);
    }
    try {
      await this.emailService.sendContactAutoReply(contact);
    } catch (error) {
      console.error('Failed to send contact auto-reply:', error);
    }
    return contact;
  }

  async findAll(): Promise<Contact[]> {
    return this.contactRepository.find({
      order: { createdAt: 'DESC' },
    });
  }

  async markAsRead(id: number) {
    return await this.contactRepository.update(id, { isRead: true });
  }

  async getUnreadCount() {
    return await this.contactRepository.count({ where: { isRead: false } });
  }
}
