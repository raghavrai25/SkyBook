package com.skybook.booking.controller;

import com.skybook.booking.dto.BookingResponse;
import com.skybook.booking.dto.CancelBookingResponse;
import com.skybook.booking.dto.HoldBookingRequest;
import com.skybook.booking.service.BookingService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/bookings")
public class BookingController {

    private final BookingService bookingService;

    public BookingController(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    @PostMapping("/hold")
    @ResponseStatus(HttpStatus.CREATED)
    public BookingResponse hold(@Valid @RequestBody HoldBookingRequest req, Authentication auth) {
        return bookingService.holdSeats(auth.getName(), req);
    }

    @PostMapping("/{id}/cancel")
    public CancelBookingResponse cancel(@PathVariable Long id, Authentication auth) {
        return bookingService.cancelBooking(auth.getName(), id);
    }

    @GetMapping("/me")
    public List<BookingResponse> myBookings(Authentication auth) {
        return bookingService.getMyBookings(auth.getName());
    }

    @GetMapping("/pnr/{pnr}")
    public BookingResponse lookupByPnr(@PathVariable String pnr) {
        return bookingService.getByPnr(pnr);
    }
}