package com.scalemint.backend.dto;

import lombok.Getter;
import lombok.Setter;

// All fields optional - the form is saved incrementally as whoever is filling it in (admin or
// client) completes sections, not all at once.
@Getter
@Setter
public class UpdateClientIntakeFormRequest {
    private String legalBusinessName;
    private String dbaName;
    private String address;
    private String phone;
    private String email;
    private String businessHours;
    private String servicesOffered;
    private String serviceArea;
    private String licenseNumbers;

    private String brandColors;
    private String tagline;

    private String aboutUsContent;
    private String testimonials;
    private String ctaPreference;
    private String domainName;
    private String existingSiteUrl;
    private String mediaFolderLink;

    private Boolean gbpExistingListing;
    private String gbpCategory;
    private String gbpDescription;

    private String domainAccessStatus;
    private String domainAccessNotes;
    private String gbpAccessStatus;
    private String gbpAccessNotes;
    @jakarta.validation.constraints.Size(max = 4000)
    private String publicBusinessName;
    @jakarta.validation.constraints.Size(max = 4000)
    private String timeZone;
    @jakarta.validation.constraints.Size(max = 4000)
    private String languages;
    @jakarta.validation.constraints.Size(max = 4000)
    private String approvalContact;
    @jakarta.validation.constraints.Size(max = 4000)
    private String businessModel;
    @jakarta.validation.constraints.Size(max = 4000)
    private String publicAddress;
    @jakarta.validation.constraints.Size(max = 4000)
    private String priorityService;
    @jakarta.validation.constraints.Size(max = 4000)
    private String idealCustomer;
    @jakarta.validation.constraints.Size(max = 4000)
    private String excludedJobs;
    @jakarta.validation.constraints.Size(max = 4000)
    private String capacity;
    @jakarta.validation.constraints.Size(max = 4000)
    private String leadExamples;
    @jakarta.validation.constraints.Size(max = 4000)
    private String buyingReasons;
    @jakarta.validation.constraints.Size(max = 4000)
    private String bookingUrl;
    @jakarta.validation.constraints.Size(max = 4000)
    private String sitePreservation;
    @jakarta.validation.constraints.Size(max = 4000)
    private String publicationRestrictions;
    @jakarta.validation.constraints.Size(max = 4000)
    private String mapsUrl;
    @jakarta.validation.constraints.Size(max = 4000)
    private String verificationStatus;
    @jakarta.validation.constraints.Size(max = 4000)
    private String holidayHours;
    @jakarta.validation.constraints.Size(max = 4000)
    private String listingIssues;
    @jakarta.validation.constraints.Size(max = 4000)
    private String customerQuestions;
    @jakarta.validation.constraints.Size(max = 4000)
    private String searchConsoleUrl;
    @jakarta.validation.constraints.Size(max = 4000)
    private String campaignOffer;
    @jakarta.validation.constraints.Size(max = 4000)
    private String targetAreas;
    @jakarta.validation.constraints.Size(max = 4000)
    private String excludedAreas;
    @jakarta.validation.constraints.Size(max = 4000)
    private String adBudget;
    @jakarta.validation.constraints.Size(max = 4000)
    private String leadDestination;
    @jakarta.validation.constraints.Size(max = 4000)
    private String qualificationQuestions;
    @jakarta.validation.constraints.Size(max = 4000)
    private String leadRecipient;
    @jakarta.validation.constraints.Size(max = 4000)
    private String backupRecipient;
    @jakarta.validation.constraints.Size(max = 4000)
    private String responseWindow;
    @jakarta.validation.constraints.Size(max = 4000)
    private String qualifiedDefinition;
    @jakarta.validation.constraints.Size(max = 4000)
    private String bookedDefinition;
    @jakarta.validation.constraints.Size(max = 4000)
    private String wonDefinition;
    @jakarta.validation.constraints.Size(max = 4000)
    private String hostingProvider;
    @jakarta.validation.constraints.Size(max = 4000)
    private String hostingAccessStatus;
    @jakarta.validation.constraints.Size(max = 4000)
    private String metaAccessStatus;
    @jakarta.validation.constraints.Size(max = 4000)
    private String searchConsoleAccessStatus;
    @jakarta.validation.constraints.Size(max = 4000)
    private String analyticsAccessStatus;
    @jakarta.validation.constraints.Size(max = 4000)
    private String sheetAccessStatus;
    @jakarta.validation.constraints.Size(max = 4000)
    private String websiteStatus;
    @jakarta.validation.constraints.Size(max = 4000)
    private String googleStatus;
    @jakarta.validation.constraints.Size(max = 4000)
    private String adsStatus;
    @jakarta.validation.constraints.Size(max = 4000)
    private String discoveryStatus;
    @jakarta.validation.constraints.Size(max = 4000)
    private String businessStatus;
    @jakarta.validation.constraints.Size(max = 4000)
    private String leadTestStatus;
    @jakarta.validation.constraints.Size(max = 4000)
    private String websiteScope;
    @jakarta.validation.constraints.Size(max = 4000)
    private String googleScope;
    @jakarta.validation.constraints.Size(max = 4000)
    private String adsScope;
}
