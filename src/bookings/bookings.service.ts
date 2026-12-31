import { Injectable, NotFoundException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Booking, BookingStatus } from '../entities/bookings.entity';
import { EmailService } from '../email.service';
import { CreateBookingDto } from '../dto/create-booking.dto';
import { UpdateBookingDto } from '../dto/update-booking.dto';
import { User } from '../entities/user.entity';

@Injectable()
export class BookingService {
  constructor(
    @InjectRepository(Booking)
    private bookingRepository: Repository<Booking>,
    @InjectRepository(User) // Added for user management
    private userRepository: Repository<User>, // Added for user management
    private emailService: EmailService,
  ) { }

  async createBooking(bookingData: CreateBookingDto, user: User): Promise<Booking> {
    // Extract price from additionalDetail
    let dbUser: User;

    if (user.id === 0) {
      // Master Admin (ID 0) check - find or create record in DB
      dbUser = await this.userRepository.findOne({ where: { email: user.email } });
      if (!dbUser) {
        // Create master admin record if it doesn't exist
        dbUser = this.userRepository.create({
          fullName: 'Lockie Admin',
          email: user.email,
          phoneNumber: '00000000',
          password: 'N/A', // Not used for master admin
          role: 'admin',
          isEmailVerified: true
        });
        dbUser = await this.userRepository.save(dbUser);
      }
    } else {
      dbUser = await this.userRepository.findOne({ where: { id: user.id } });
    }

    if (!dbUser) {
      throw new UnauthorizedException('User record not found in database');
    }

    const { totalAmount } = bookingData.additionalDetails || { totalAmount: 0 };
    const booking = this.bookingRepository.create({
      serviceName: bookingData.serviceName,
      userEmail: user.email,
      status: BookingStatus.PENDING,
      user: dbUser,
      totalAmount: isNaN(Number(totalAmount)) ? 0 : Number(totalAmount),
      additionalDetails: bookingData.additionalDetails || {}
    });

    const savedBooking = await this.bookingRepository.save(booking);

    // Shield booking creation from email failures
    try {
      await this.emailService.sendBookingNotification(savedBooking);
    } catch (emailError) {
      console.error('Failed to send booking notification email:', emailError);
    }
    try {
      await this.emailService.sendBookingReceivedAutoReply(savedBooking);
    } catch (emailError) {
      console.error('Failed to send booking auto-reply email:', emailError);
    }

    return savedBooking;
  }

  async updateBooking(id: number, updateBookingDto: UpdateBookingDto, user?: User): Promise<Booking> {
    const booking = await this.bookingRepository.findOne({
      where: { id },
      relations: ['user']
    });

    if (!booking) {
      throw new NotFoundException(`Booking #${id} not found`);
    }

    // If user is provided and not admin, check if they own the booking
    if (user && user.role !== 'admin' && booking.user.id !== user.id) {
      throw new ForbiddenException('You are not authorized to update this booking');
    }

    // Prevent updating if booking is in a final state
    if ([BookingStatus.CONFIRMED, BookingStatus.CANCELLED, BookingStatus.DELIVERED].includes(booking.status)) {
      throw new ForbiddenException(`Cannot update ${booking.status.toLowerCase()} booking`);
    }

    if (updateBookingDto.serviceName) {
      booking.serviceName = updateBookingDto.serviceName;
    }

    if (updateBookingDto.additionalDetails) {
      booking.additionalDetails = {
        ...booking.additionalDetails,
        ...updateBookingDto.additionalDetails
      };
    }

    const savedBooking = await this.bookingRepository.save(booking);
    await this.emailService.sendBookingUpdateNotification(savedBooking);

    return savedBooking;
  }

  async changeStatus(id: number, newStatus: BookingStatus, user?: User): Promise<Booking> {
    const booking = await this.bookingRepository.findOne({
      where: { id },
      relations: ['user']
    });

    if (!booking) {
      throw new NotFoundException(`Booking #${id} not found`);
    }

    // Status transition validations
    if (booking.status === BookingStatus.CANCELLED) {
      throw new ForbiddenException('Cannot change status of cancelled booking');
    }

    if (booking.status === BookingStatus.DELIVERED) {
      throw new ForbiddenException('Cannot change status of delivered booking');
    }

    if (booking.status === BookingStatus.CONFIRMED && newStatus === BookingStatus.PENDING) {
      throw new ForbiddenException('Cannot change confirmed booking back to pending');
    }

    // Only allow specific status transitions
    const allowedTransitions = {
      [BookingStatus.PENDING]: [BookingStatus.CONFIRMED, BookingStatus.CANCELLED],
      [BookingStatus.CONFIRMED]: [BookingStatus.DELIVERED, BookingStatus.CANCELLED],
      [BookingStatus.DELIVERED]: [],
      [BookingStatus.CANCELLED]: [],
    };

    if (!allowedTransitions[booking.status].includes(newStatus)) {
      throw new ForbiddenException(`Cannot change status from ${booking.status} to ${newStatus}`);
    }

    booking.status = newStatus;
    const savedBooking = await this.bookingRepository.save(booking);

    // Send appropriate notifications based on status change
    // Shield booking status change from email failures
    try {
      switch (newStatus) {
        case BookingStatus.CONFIRMED:
          await this.emailService.sendBookingConfirmedNotification(savedBooking);
          break;
        case BookingStatus.DELIVERED:
          await this.emailService.sendServiceDeliveredNotification(savedBooking);
          break;
        case BookingStatus.CANCELLED:
          await this.emailService.sendBookingCancellationNotification(savedBooking);
          break;
      }
    } catch (emailError) {
      console.error(`Failed to send status update email (${newStatus}):`, emailError);
    }

    return savedBooking;
  }

  async confirmBooking(id: number): Promise<Booking> {
    return this.changeStatus(id, BookingStatus.CONFIRMED);
  }

  async markAsDelivered(id: number): Promise<Booking> {
    return this.changeStatus(id, BookingStatus.DELIVERED);
  }

  async cancelBooking(id: number, user?: User): Promise<Booking> {
    const booking = await this.bookingRepository.findOne({
      where: { id },
      relations: ['user']
    });

    if (!booking) {
      throw new NotFoundException(`Booking #${id} not found`);
    }

    // Only allow cancellation if it's the booking owner or an admin
    if (user && user.role !== 'admin' && booking.user.id !== user.id) {
      throw new ForbiddenException('You are not authorized to cancel this booking');
    }

    return this.changeStatus(id, BookingStatus.CANCELLED, user);
  }

  async getUserBookings(userId: number): Promise<Booking[]> {
    return this.bookingRepository.find({
      where: { user: { id: userId } },
      order: { createdAt: 'DESC' }
    });
  }

  async getBookingById(id: number): Promise<Booking> {
    const booking = await this.bookingRepository.findOne({
      where: { id },
      relations: ['user']
    });

    if (!booking) {
      throw new NotFoundException(`Booking #${id} not found`);
    }

    return booking;
  }

  async getAllBookings(): Promise<Booking[]> {
    return this.bookingRepository.find({
      relations: ['user'],
      order: { createdAt: 'DESC' }
    });
  }

  async markAsRead(id: number) {
    return await this.bookingRepository.update(id, { isRead: true });
  }

  async getUnreadCounts() {
    return await this.bookingRepository.count({ where: { isRead: false } });
  }
}
