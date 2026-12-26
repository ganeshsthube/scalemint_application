package com.scalemint.backend.dto;

import com.scalemint.backend.entity.Lead;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

// All fields optional - only non-null ones get applied. Lets a client fill in a name once
// they've called back a lead that was imported with just a phone number.
@Getter
@Setter
public class UpdateLeadRequest {
    private String name;
    private String phone;
    private String email;
    private String notes;
    private String nextAction;
    private java.time.Instant followUpAt;
    private boolean clearFollowUpAt;
    private String labels;
    private java.util.UUID ownerId;
    private boolean clearOwner;
    // Null means "leave as-is"; blank re-buckets to the source's default "Uncategorized"
    // campaign (same resolution rule as lead creation) - lets a mis-attributed lead be fixed.
    private String campaignName;
    // The premium/commission value once this lead is WON - entered separately, often after
    // the stage transition itself since the exact figure isn't always known immediately.
    private BigDecimal dealValue;
    private boolean clearDealValue;
    // Why a lead was marked LOST - also entered separately from the transition itself.
    private Lead.LostReason lostReason;
}
