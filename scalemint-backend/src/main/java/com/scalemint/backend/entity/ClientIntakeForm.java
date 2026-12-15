package com.scalemint.backend.entity;

import jakarta.persistence.*;
import lombok.*;

import java.util.UUID;

// Everything needed to build the client's website and Google Business Profile - one row per
// workspace, filled in by whoever gets to it first (admin from the sales call, or the client
// directly). Third-party account access (domain registrar, Google) is tracked as a status/note,
// never a stored password - that access is granted directly on those platforms, not through us.
@Entity
@Table(name = "client_intake_forms")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ClientIntakeForm {

    @Id
    @GeneratedValue
    private UUID id;

    @OneToOne
    @JoinColumn(name = "workspace_id", nullable = false, unique = true)
    private BusinessWorkspace workspace;

    // Business Basics
    private String legalBusinessName;
    private String dbaName;
    private String address;
    private String phone;
    private String email;
    private String businessHours;

    @Column(columnDefinition = "TEXT")
    private String servicesOffered;

    private String serviceArea;
    private String licenseNumbers;

    // Branding
    private String logoPath;
    private String logoOriginalFileName;
    private String brandColors;
    private String tagline;

    // Website Content
    @Column(columnDefinition = "TEXT")
    private String aboutUsContent;

    @Column(columnDefinition = "TEXT")
    private String testimonials;

    private String ctaPreference;
    private String domainName;
    private String existingSiteUrl;
    private String mediaFolderLink;

    // Google Business Profile
    @Builder.Default
    private boolean gbpExistingListing = false;

    private String gbpCategory;

    @Column(columnDefinition = "TEXT")
    private String gbpDescription;

    // Access/Admin - status + notes only, never a password
    private String domainAccessStatus;

    @Column(columnDefinition = "TEXT")
    private String domainAccessNotes;

    private String gbpAccessStatus;

    @Column(columnDefinition = "TEXT")
    private String gbpAccessNotes;

    @Column(columnDefinition = "TEXT")
    private String publicBusinessName;

    @Column(columnDefinition = "TEXT")
    private String timeZone;

    @Column(columnDefinition = "TEXT")
    private String languages;

    @Column(columnDefinition = "TEXT")
    private String approvalContact;

    @Column(columnDefinition = "TEXT")
    private String businessModel;

    @Column(columnDefinition = "TEXT")
    private String publicAddress;

    @Column(columnDefinition = "TEXT")
    private String priorityService;

    @Column(columnDefinition = "TEXT")
    private String idealCustomer;

    @Column(columnDefinition = "TEXT")
    private String excludedJobs;

    @Column(columnDefinition = "TEXT")
    private String capacity;

    @Column(columnDefinition = "TEXT")
    private String leadExamples;

    @Column(columnDefinition = "TEXT")
    private String buyingReasons;

    @Column(columnDefinition = "TEXT")
    private String bookingUrl;

    @Column(columnDefinition = "TEXT")
    private String sitePreservation;

    @Column(columnDefinition = "TEXT")
    private String publicationRestrictions;

    @Column(columnDefinition = "TEXT")
    private String mapsUrl;

    @Column(columnDefinition = "TEXT")
    private String verificationStatus;

    @Column(columnDefinition = "TEXT")
    private String holidayHours;

    @Column(columnDefinition = "TEXT")
    private String listingIssues;

    @Column(columnDefinition = "TEXT")
    private String customerQuestions;

    @Column(columnDefinition = "TEXT")
    private String searchConsoleUrl;

    @Column(columnDefinition = "TEXT")
    private String campaignOffer;

    @Column(columnDefinition = "TEXT")
    private String targetAreas;

    @Column(columnDefinition = "TEXT")
    private String excludedAreas;

    @Column(columnDefinition = "TEXT")
    private String adBudget;

    @Column(columnDefinition = "TEXT")
    private String leadDestination;

    @Column(columnDefinition = "TEXT")
    private String qualificationQuestions;

    @Column(columnDefinition = "TEXT")
    private String leadRecipient;

    @Column(columnDefinition = "TEXT")
    private String backupRecipient;

    @Column(columnDefinition = "TEXT")
    private String responseWindow;

    @Column(columnDefinition = "TEXT")
    private String qualifiedDefinition;

    @Column(columnDefinition = "TEXT")
    private String bookedDefinition;

    @Column(columnDefinition = "TEXT")
    private String wonDefinition;

    @Column(columnDefinition = "TEXT")
    private String hostingProvider;

    @Column(columnDefinition = "TEXT")
    private String hostingAccessStatus;

    @Column(columnDefinition = "TEXT")
    private String metaAccessStatus;

    @Column(columnDefinition = "TEXT")
    private String searchConsoleAccessStatus;

    @Column(columnDefinition = "TEXT")
    private String analyticsAccessStatus;

    @Column(columnDefinition = "TEXT")
    private String sheetAccessStatus;

    @Column(columnDefinition = "TEXT")
    private String websiteStatus;

    @Column(columnDefinition = "TEXT")
    private String googleStatus;

    @Column(columnDefinition = "TEXT")
    private String adsStatus;

    @Column(columnDefinition = "TEXT")
    private String discoveryStatus;

    @Column(columnDefinition = "TEXT")
    private String businessStatus;

    @Column(columnDefinition = "TEXT")
    private String leadTestStatus;

    @Column(columnDefinition = "TEXT")
    private String websiteScope;

    @Column(columnDefinition = "TEXT")
    private String googleScope;

    @Column(columnDefinition = "TEXT")
    private String adsScope;
}
