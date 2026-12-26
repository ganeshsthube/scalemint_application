package com.scalemint.backend.service;

import com.scalemint.backend.entity.Meeting;
import com.scalemint.backend.entity.MeetingAttendee;
import com.scalemint.backend.entity.MeetingInvitationDelivery;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.dto.MeetingInvitationDeliveryResponse;
import com.scalemint.backend.repository.MeetingInvitationDeliveryRepository;
import com.scalemint.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class MeetingInvitationService {
    private static final DateTimeFormatter ICS_UTC = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'").withZone(ZoneOffset.UTC);
    private static final DateTimeFormatter DISPLAY_TIME = DateTimeFormatter.ofPattern("EEE, MMM d, yyyy 'at' h:mm a z", Locale.US);

    private final MeetingInvitationDeliveryRepository deliveryRepository;
    private final UserRepository userRepository;
    private final ResendEmailService emailService;

    @Value("${resend.from-email:onboarding@resend.dev}")
    private String fromEmail;

    public void sendInitial(Meeting meeting, List<MeetingAttendee> attendees) {
        deliver(meeting, attendees, Meeting.InvitationAction.REQUEST, meeting.getInvitationSequence(), recipients(meeting, attendees));
    }

    public void sendReschedule(Meeting meeting, List<MeetingAttendee> attendees) {
        int sequence = meeting.getInvitationSequence();
        Meeting.InvitationAction action = meeting.getLastInvitationAction();
        deliver(meeting, attendees, action, sequence, recipients(meeting, attendees));
    }

    public Meeting.InvitationAction actionForReschedule(UUID meetingId, int nextSequence) {
        return deliveryRepository.existsByMeetingIdAndSequenceLessThanAndStatus(
                meetingId, nextSequence, MeetingInvitationDelivery.DeliveryStatus.SENT)
                ? Meeting.InvitationAction.UPDATE : Meeting.InvitationAction.REQUEST;
    }

    public void sendCancellation(Meeting meeting, List<MeetingAttendee> attendees) {
        int sequence = meeting.getInvitationSequence();
        List<MeetingInvitationDelivery> previous = deliveryRepository.findByMeetingId(meeting.getId());
        Map<String, Recipient> previouslyInvited = new LinkedHashMap<>();
        for (MeetingInvitationDelivery delivery : previous) {
            if (delivery.getStatus() == MeetingInvitationDelivery.DeliveryStatus.SENT
                    && delivery.getSequence() < sequence) {
                previouslyInvited.putIfAbsent(delivery.getRecipientEmail().toLowerCase(Locale.ROOT),
                        new Recipient(delivery.getRecipientName(), delivery.getRecipientEmail()));
            }
        }
        meeting.setLastInvitationAction(Meeting.InvitationAction.CANCEL);
        deliver(meeting, attendees, Meeting.InvitationAction.CANCEL, sequence,
                new ArrayList<>(previouslyInvited.values()));
    }

    public void retryLatestFailed(Meeting meeting) {
        Meeting.InvitationAction action = meeting.getLastInvitationAction();
        if (action == null) return;
        List<MeetingInvitationDelivery> latest = deliveryRepository.findByMeetingIdAndSequence(meeting.getId(), meeting.getInvitationSequence());
        List<Recipient> allRecipients = latest.stream()
                .map(delivery -> new Recipient(delivery.getRecipientName(), delivery.getRecipientEmail()))
                .toList();
        String calendar = createCalendar(meeting, allRecipients, action, meeting.getInvitationSequence());
        List<MeetingInvitationDelivery> retryRows = new ArrayList<>(deliveryRepository.findByMeetingIdAndSequenceAndActionAndStatus(
                meeting.getId(), meeting.getInvitationSequence(), action, MeetingInvitationDelivery.DeliveryStatus.FAILED));
        deliveryRepository.findByMeetingIdAndSequenceAndStatus(meeting.getId(), meeting.getInvitationSequence(),
                        MeetingInvitationDelivery.DeliveryStatus.PENDING)
                .stream().filter(delivery -> delivery.getAction() == action).forEach(retryRows::add);
        for (MeetingInvitationDelivery delivery : retryRows) {
            send(delivery, meeting, action, calendar);
        }
    }

    public InvitationSummary summary(Meeting meeting) {
        List<MeetingInvitationDelivery> rows = deliveryRepository.findByMeetingIdAndSequence(
                meeting.getId(), meeting.getInvitationSequence());
        if (rows.isEmpty()) return new InvitationSummary("NOT_SENT", 0, 0);
        long failed = rows.stream().filter(row -> row.getStatus() != MeetingInvitationDelivery.DeliveryStatus.SENT).count();
        long sent = rows.stream().filter(row -> row.getStatus() == MeetingInvitationDelivery.DeliveryStatus.SENT).count();
        String status = failed == 0 && sent == rows.size() ? "SENT"
                : sent == 0 && failed == rows.size() ? "FAILED" : "PARTIAL";
        return new InvitationSummary(status, (int) failed, rows.size());
    }

    public List<MeetingInvitationDeliveryResponse> deliveryDetails(Meeting meeting) {
        return deliveryRepository.findByMeetingIdAndSequenceOrderByRecipientEmail(
                        meeting.getId(), meeting.getInvitationSequence())
                .stream().map(MeetingInvitationDeliveryResponse::new).toList();
    }

    private void deliver(Meeting meeting, List<MeetingAttendee> attendees, Meeting.InvitationAction action,
                         int sequence, List<Recipient> recipients) {
        if (recipients.isEmpty()) return;
        String calendar = createCalendar(meeting, recipients, action, sequence);
        for (Recipient recipient : recipients) {
            MeetingInvitationDelivery row = deliveryRepository.findByMeetingIdAndSequence(meeting.getId(), sequence).stream()
                    .filter(item -> item.getRecipientEmail().equalsIgnoreCase(recipient.email()))
                    .findFirst().orElseGet(() -> deliveryRepository.save(MeetingInvitationDelivery.builder()
                            .meeting(meeting).recipientEmail(recipient.email()).recipientName(recipient.name())
                            .action(action).sequence(sequence).status(MeetingInvitationDelivery.DeliveryStatus.PENDING).build()));
            send(row, meeting, action, calendar);
        }
    }

    private void send(MeetingInvitationDelivery row, Meeting meeting, Meeting.InvitationAction action, String calendar) {
        ZonedDateTime start = meeting.getScheduledAt().atZone(zone(meeting.getTimezone()));
        String eventName = meeting.getType().name().replace('_', ' ');
        String actionText = switch (action) {
            case REQUEST -> "Invitation";
            case UPDATE -> "Updated invitation";
            case CANCEL -> "Cancelled meeting";
        };
        String subject = actionText + ": " + eventName + " — " + meeting.getWorkspace().getBusinessName();
        String heading = switch (action) {
            case REQUEST -> "You’re invited to a ScaleMint meeting";
            case UPDATE -> "A ScaleMint meeting has changed";
            case CANCEL -> "A ScaleMint meeting has been cancelled";
        };
        List<String> details = List.of(
                eventName + " · " + meeting.getWorkspace().getBusinessName(),
                "Time: " + DISPLAY_TIME.format(start) + " (" + meeting.getTimezone() + ")",
                "Duration: " + meeting.getDurationMinutes() + " minutes",
                action == Meeting.InvitationAction.CANCEL ? "Please remove the attached cancelled event from your calendar." : "The attached calendar event can be added to your calendar."
        );
        String filename = "scalemint-meeting-" + meeting.getId() + ".ics";
        String idempotencyKey = "meeting-" + meeting.getId() + "-" + row.getSequence() + "-"
                + row.getAction().name().toLowerCase(Locale.ROOT) + "-" + emailHash(row.getRecipientEmail());
        String joinLink = action == Meeting.InvitationAction.CANCEL ? null : meeting.getMeetingLink();
        ResendEmailService.MeetingEmailResult result = emailService.sendMeetingInvitation(
                row.getRecipientEmail(), subject, heading, details, joinLink, calendar, filename, idempotencyKey);
        row.setAttemptedAt(Instant.now());
        row.setStatus(result.sent() ? MeetingInvitationDelivery.DeliveryStatus.SENT : MeetingInvitationDelivery.DeliveryStatus.FAILED);
        row.setSentAt(result.sent() ? Instant.now() : null);
        row.setLastError(result.error());
        row.setResendEmailId(result.emailId());
        deliveryRepository.save(row);
    }

    private List<Recipient> recipients(Meeting meeting, List<MeetingAttendee> attendees) {
        Map<String, Recipient> unique = new LinkedHashMap<>();
        userRepository.findByWorkspaceIdAndRole(meeting.getWorkspace().getId(), User.Role.CLIENT)
                .ifPresent(client -> add(unique, client.getName(), client.getEmail()));
        add(unique, meeting.getWorkspace().getContactName(), meeting.getWorkspace().getContactEmail());
        if (meeting.getAssignedUser() != null) add(unique, meeting.getAssignedUser().getName(), meeting.getAssignedUser().getEmail());
        attendees.forEach(attendee -> add(unique, attendee.getUser().getName(), attendee.getUser().getEmail()));
        return new ArrayList<>(unique.values());
    }

    private void add(Map<String, Recipient> recipients, String name, String email) {
        if (email == null || email.isBlank()) return;
        String normalized = email.trim().toLowerCase(Locale.ROOT);
        recipients.putIfAbsent(normalized, new Recipient(name == null || name.isBlank() ? email.trim() : name.trim(), email.trim()));
    }

    private String createCalendar(Meeting meeting, List<Recipient> recipients, Meeting.InvitationAction action, int sequence) {
        ZoneId zone = zone(meeting.getTimezone());
        ZonedDateTime start = meeting.getScheduledAt().atZone(zone);
        Instant startInstant = start.toInstant();
        Instant endInstant = start.plusMinutes(meeting.getDurationMinutes()).toInstant();
        String method = action == Meeting.InvitationAction.CANCEL ? "CANCEL" : "REQUEST";
        String eventName = meeting.getType().name().replace('_', ' ') + " — " + meeting.getWorkspace().getBusinessName();
        StringBuilder ics = new StringBuilder("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//ScaleMint Media//Meeting Invitations//EN\r\nCALSCALE:GREGORIAN\r\nMETHOD:")
                .append(method).append("\r\nBEGIN:VEVENT\r\n")
                .append("UID:").append(meeting.getId()).append("@scalemintmedia.com\r\n")
                .append("SEQUENCE:").append(sequence).append("\r\n")
                .append("DTSTAMP:").append(ICS_UTC.format(Instant.now())).append("\r\n")
                .append("DTSTART:").append(ICS_UTC.format(startInstant)).append("\r\n")
                .append("DTEND:").append(ICS_UTC.format(endInstant)).append("\r\n")
                .append("SUMMARY:").append(icsEscape(eventName)).append("\r\n")
                .append("DESCRIPTION:").append(icsEscape(action == Meeting.InvitationAction.CANCEL ? "This ScaleMint meeting was cancelled."
                        : meeting.getMeetingLink() == null ? "ScaleMint meeting" : "Join meeting: " + meeting.getMeetingLink())).append("\r\n")
                .append("STATUS:").append(action == Meeting.InvitationAction.CANCEL ? "CANCELLED" : "CONFIRMED").append("\r\n")
                .append("ORGANIZER;CN=ScaleMint Media:MAILTO:").append(organizerEmail()).append("\r\n");
        if (action != Meeting.InvitationAction.CANCEL && meeting.getMeetingLink() != null && !meeting.getMeetingLink().isBlank()) {
            ics.append("URL:").append(icsEscape(meeting.getMeetingLink())).append("\r\n");
        }
        recipients.forEach(recipient -> ics.append("ATTENDEE;CN=").append(icsEscape(recipient.name()))
                .append(";RSVP=TRUE:MAILTO:").append(recipient.email()).append("\r\n"));
        return ics.append("END:VEVENT\r\nEND:VCALENDAR\r\n").toString();
    }

    private ZoneId zone(String timezone) {
        try {
            return ZoneId.of(timezone);
        } catch (Exception ignored) {
            return ZoneOffset.UTC;
        }
    }

    private String organizerEmail() {
        if (fromEmail == null) return "onboarding@resend.dev";
        var matcher = java.util.regex.Pattern.compile("<([^>]+)>").matcher(fromEmail);
        return matcher.find() ? matcher.group(1) : fromEmail.trim();
    }

    private String icsEscape(String value) {
        if (value == null) return "";
        return value.replace("\\", "\\\\").replace("\r\n", "\n").replace("\n", "\\n")
                .replace(",", "\\,").replace(";", "\\;");
    }

    private String emailHash(String email) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(email.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash, 0, 8);
        } catch (Exception ignored) {
            return Integer.toHexString(email.toLowerCase(Locale.ROOT).hashCode());
        }
    }

    public record InvitationSummary(String status, int failureCount, int recipientCount) {}
    private record Recipient(String name, String email) {}
}
