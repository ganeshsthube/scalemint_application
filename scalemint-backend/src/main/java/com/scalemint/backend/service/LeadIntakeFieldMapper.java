package com.scalemint.backend.service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Shared header normalization and field suggestions for CSV and Google Sheets intake. */
public final class LeadIntakeFieldMapper {
    public record Field(String key, String label, boolean canonical) {}

    public static final List<Field> FIELDS = List.of(
            new Field("name", "Full name", true),
            new Field("firstName", "First name", true),
            new Field("lastName", "Last name", true),
            new Field("email", "Email", true),
            new Field("phone", "Phone", true),
            new Field("campaignName", "Campaign name", true),
            new Field("externalLeadId", "Source lead ID", true),
            new Field("sourceSubmittedAt", "Lead submitted at", true),
            new Field("serviceLine", "Service line", true),
            new Field("location", "Location", true),
            new Field("currentlyInsured", "Currently insured", true),
            new Field("purchaseTimeline", "Purchase timeline", true),
            new Field("consentText", "Consent text", true),
            new Field("consentTimestamp", "Consent timestamp", true),
            new Field("labels", "Labels", true),
            new Field("notes", "Notes", true),
            new Field("utmSource", "UTM source", false),
            new Field("utmMedium", "UTM medium", false),
            new Field("utmCampaign", "UTM campaign", false),
            new Field("utmContent", "UTM content", false),
            new Field("utmTerm", "UTM term", false),
            new Field("sourceCampaignId", "Source campaign ID", false),
            new Field("sourceAdSetId", "Source ad set ID", false),
            new Field("sourceAdId", "Source ad ID", false),
            new Field("sourceFormId", "Source form ID", false)
    );

    private static final Map<String, Set<String>> ALIASES = Map.ofEntries(
            Map.entry("name", Set.of("name", "fullname", "contactname", "leadname")),
            Map.entry("firstName", Set.of("firstname", "givenname")),
            Map.entry("lastName", Set.of("lastname", "surname", "familyname")),
            Map.entry("email", Set.of("email", "emailaddress", "e-mail")),
            Map.entry("phone", Set.of("phone", "phonenumber", "mobile", "mobilenumber", "contactnumber", "telephone")),
            Map.entry("campaignName", Set.of("campaign", "campaignname", "campaign_name", "adname", "formname")),
            Map.entry("externalLeadId", Set.of("id", "leadid", "leadgenid", "externalid", "submissionid")),
            Map.entry("sourceSubmittedAt", Set.of("createdtime", "createdat", "submittedat", "submissiontime", "leadcreatedtime")),
            Map.entry("serviceLine", Set.of("serviceline", "product", "insuranceproduct", "insurance_type", "insuranceproducttype")),
            Map.entry("location", Set.of("location", "city", "zip", "zipcode", "postalcode", "postcode", "state", "province")),
            Map.entry("currentlyInsured", Set.of("currentlyinsured", "areyoucurrentlyinsured", "insured")),
            Map.entry("purchaseTimeline", Set.of("purchasetimeline", "whenlooking", "buyingtimeline", "timeline")),
            Map.entry("consentText", Set.of("consent", "consenttext", "consentstatement", "privacyconsent")),
            Map.entry("consentTimestamp", Set.of("consenttimestamp", "consentedat", "consenttime")),
            Map.entry("labels", Set.of("labels", "tags")),
            Map.entry("notes", Set.of("notes", "comments", "message")),
            Map.entry("utmSource", Set.of("utmsource")),
            Map.entry("utmMedium", Set.of("utmmedium")),
            Map.entry("utmCampaign", Set.of("utmcampaign")),
            Map.entry("utmContent", Set.of("utmcontent")),
            Map.entry("utmTerm", Set.of("utmterm")),
            Map.entry("sourceCampaignId", Set.of("campaignid", "sourcecampaignid", "meta_campaign_id")),
            Map.entry("sourceAdSetId", Set.of("adsetid", "adset_id")),
            Map.entry("sourceAdId", Set.of("adid", "ad_id")),
            Map.entry("sourceFormId", Set.of("formid", "leadformid", "sourceformid"))
    );

    private LeadIntakeFieldMapper() {}

    public static String normalizeHeader(String header) {
        return header == null ? "" : header.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
    }

    public static Map<String, String> suggest(List<String> headers) {
        Map<String, String> suggestions = new LinkedHashMap<>();
        for (Field field : FIELDS) {
            for (String header : headers) {
                String normalized = normalizeHeader(header);
                if (normalized.equals(normalizeHeader(field.key())) || ALIASES.getOrDefault(field.key(), Set.of()).stream()
                        .map(LeadIntakeFieldMapper::normalizeHeader).anyMatch(normalized::equals)) {
                    suggestions.put(field.key(), header);
                    break;
                }
            }
        }
        if (!suggestions.containsKey("name") && suggestions.containsKey("firstName")) {
            // Keep the split fields mapped so import can compose the canonical name.
        }
        return suggestions;
    }

    public static List<String> labelsForKeys(Iterable<String> keys) {
        Map<String, String> labels = new LinkedHashMap<>();
        FIELDS.forEach(field -> labels.put(field.key(), field.label()));
        java.util.ArrayList<String> result = new java.util.ArrayList<>();
        for (String key : keys) result.add(labels.getOrDefault(key, key));
        return result;
    }
}
