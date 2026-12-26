package com.scalemint.backend.domain;

import com.scalemint.backend.entity.ClientIntakeForm;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Shared completion rules for the client brief used by both the API and checklist workflow. */
public final class ClientIntakeReadiness {
    private ClientIntakeReadiness() {}

    public static List<String> missingRequiredInformation(ClientIntakeForm form) {
        List<String> missing = new ArrayList<>();
        if (form == null) {
            return List.of(
                    "Business name (public or legal)",
                    "Public phone",
                    "Public email",
                    "Services offered",
                    "Service area",
                    "Business model",
                    "Priority service",
                    "Ideal customer",
                    "Main website action (call, quote, or booking)",
                    "Public business hours (or by-appointment hours)"
            );
        }

        if (blank(form.getPublicBusinessName()) && blank(form.getLegalBusinessName())) {
            missing.add("Business name (public or legal)");
        }
        require(missing, "Public phone", form.getPhone());
        require(missing, "Public email", form.getEmail());
        require(missing, "Services offered", form.getServicesOffered());
        require(missing, "Service area", form.getServiceArea());
        require(missing, "Business model", form.getBusinessModel());
        require(missing, "Priority service", form.getPriorityService());
        require(missing, "Ideal customer", form.getIdealCustomer());

        boolean websiteIncluded = !"out of scope".equals(value(form.getWebsiteScope()));
        boolean googleIncluded = !"out of scope".equals(value(form.getGoogleScope()));
        boolean onlineOnly = "online only".equals(value(form.getBusinessModel()));

        if (websiteIncluded) {
            require(missing, "Main website action (call, quote, or booking)", form.getCtaPreference());
        }
        if (googleIncluded && !onlineOnly) {
            require(missing, "Public business hours (or by-appointment hours)", form.getBusinessHours());
        }
        return List.copyOf(missing);
    }

    private static void require(List<String> missing, String label, String value) {
        if (blank(value)) missing.add(label);
    }

    private static boolean blank(String value) {
        return value == null || value.isBlank();
    }

    private static String value(String value) {
        return value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
    }
}
