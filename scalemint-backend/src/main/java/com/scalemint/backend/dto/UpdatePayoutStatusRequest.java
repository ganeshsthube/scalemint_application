package com.scalemint.backend.dto;

import com.scalemint.backend.entity.Payout;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class UpdatePayoutStatusRequest {

    @NotNull
    private Payout.PayoutStatus status;
}
