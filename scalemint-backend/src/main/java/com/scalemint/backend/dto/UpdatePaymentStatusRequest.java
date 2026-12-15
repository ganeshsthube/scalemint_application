package com.scalemint.backend.dto;

import com.scalemint.backend.entity.ClientPayment;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class UpdatePaymentStatusRequest {

    @NotNull
    private ClientPayment.PaymentStatus status;
}
