package com.skybook.payment.controller;

import com.skybook.payment.dto.PaymentResponse;
import com.skybook.payment.dto.SimulatePaymentRequest;
import com.skybook.payment.service.PaymentService;
import jakarta.validation.Valid;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/payments")
public class PaymentController {

    private final PaymentService paymentService;

    public PaymentController(PaymentService paymentService) {
        this.paymentService = paymentService;
    }

    @PostMapping("/simulate")
    public PaymentResponse simulate(@Valid @RequestBody SimulatePaymentRequest req, Authentication auth) {
        return paymentService.simulate(auth.getName(), req);
    }
}