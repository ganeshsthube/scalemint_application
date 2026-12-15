package com.scalemint.backend.service;

import com.scalemint.backend.dto.LeadAnalyticsResponse;
import com.scalemint.backend.entity.CampaignSpend;
import com.scalemint.backend.entity.Lead;
import com.scalemint.backend.entity.LeadStageHistory;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.entity.WorkspaceAssignment;
import com.scalemint.backend.repository.CampaignSpendRepository;
import com.scalemint.backend.repository.LeadRepository;
import com.scalemint.backend.repository.LeadStageHistoryRepository;
import com.scalemint.backend.repository.WorkspaceAssignmentRepository;
import com.scalemint.backend.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

// Computed in-memory from the workspace's own leads/spend rather than database aggregation
// queries - at this app's scale (a handful of workspaces, each with at most a few hundred
// leads) that's simpler and just as fast as hand-rolled date-bucketing SQL.
@Service
@RequiredArgsConstructor
public class LeadAnalyticsService {

    private static final int DEFAULT_RANGE_DAYS = 30;

    private static final List<Lead.LeadStage> NON_TERMINAL_STAGES = List.of(
            Lead.LeadStage.NEW, Lead.LeadStage.CONTACTED, Lead.LeadStage.QUALIFIED,
            Lead.LeadStage.APPOINTMENT, Lead.LeadStage.QUOTE_SENT);

    private final LeadRepository leadRepository;
    private final CampaignSpendRepository campaignSpendRepository;
    private final LeadStageHistoryRepository leadStageHistoryRepository;
    private final WorkspaceAssignmentRepository assignmentRepository;

    public enum Granularity { DAY, WEEK, MONTH }

    public LeadAnalyticsResponse getAnalytics(UUID workspaceId, LocalDate startDate, LocalDate endDate, Granularity granularity) {
        assertCanAccessAnalytics(workspaceId);

        LocalDate resolvedEnd = endDate != null ? endDate : LocalDate.now();
        LocalDate resolvedStart = startDate != null ? startDate : resolvedEnd.minusDays(DEFAULT_RANGE_DAYS - 1);
        if (resolvedStart.isAfter(resolvedEnd)) {
            throw new IllegalArgumentException("startDate must not be after endDate");
        }
        Granularity resolvedGranularity = granularity != null ? granularity : Granularity.WEEK;

        LocalDateTime start = resolvedStart.atStartOfDay();
        LocalDateTime end = resolvedEnd.plusDays(1).atStartOfDay();
        List<Lead> leads = leadRepository.findByWorkspaceIdAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(workspaceId, start, end);
        List<CampaignSpend> spends = campaignSpendRepository
                .findByCampaign_WorkspaceIdAndRecordedAtGreaterThanEqualAndRecordedAtLessThan(workspaceId, start, end);
        List<LeadStageHistory> history = leads.isEmpty() ? List.of() : leadStageHistoryRepository
                .findByLead_WorkspaceIdAndLead_CreatedAtGreaterThanEqualAndLead_CreatedAtLessThan(workspaceId, start, end);

        return new LeadAnalyticsResponse(
                resolvedStart,
                resolvedEnd,
                buildFunnel(leads),
                buildTrend(leads, spends, resolvedStart, resolvedEnd, resolvedGranularity),
                buildSpeedToLead(leads),
                buildQualityBreakdown(leads),
                buildStageVelocity(leads, history),
                buildLostReasonBreakdown(leads)
        );
    }

    private List<LeadAnalyticsResponse.StageCount> buildFunnel(List<Lead> leads) {
        Map<Lead.LeadStage, Long> counts = leads.stream()
                .collect(Collectors.groupingBy(Lead::getStage, Collectors.counting()));
        List<LeadAnalyticsResponse.StageCount> result = new ArrayList<>();
        for (Lead.LeadStage stage : Lead.LeadStage.values()) {
            result.add(new LeadAnalyticsResponse.StageCount(stage.name(), counts.getOrDefault(stage, 0L)));
        }
        return result;
    }

    // One point per day/ISO-week(Monday-start)/calendar-month covering [startDate, endDate].
    private List<LeadAnalyticsResponse.TrendPoint> buildTrend(List<Lead> leads, List<CampaignSpend> spends,
                                                                LocalDate startDate, LocalDate endDate, Granularity granularity) {
        LocalDate firstBucketStart = switch (granularity) {
            case DAY -> startDate;
            case WEEK -> startDate.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            case MONTH -> startDate.withDayOfMonth(1);
        };

        List<LeadAnalyticsResponse.TrendPoint> points = new ArrayList<>();
        for (LocalDate cursor = firstBucketStart; !cursor.isAfter(endDate); cursor = nextBucketStart(cursor, granularity)) {
            final LocalDate bucketStart = cursor;
            final LocalDate bucketEnd = nextBucketStart(cursor, granularity);

            long leadCount = leads.stream()
                    .filter(l -> inBucket(l.getCreatedAt().toLocalDate(), bucketStart, bucketEnd))
                    .count();

            BigDecimal spend = spends.stream()
                    .filter(s -> inBucket(s.getRecordedAt().toLocalDate(), bucketStart, bucketEnd))
                    .map(CampaignSpend::getAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            BigDecimal costPerLead = (leadCount == 0 || spend.compareTo(BigDecimal.ZERO) == 0)
                    ? null
                    : spend.divide(BigDecimal.valueOf(leadCount), 2, RoundingMode.HALF_UP);

            points.add(new LeadAnalyticsResponse.TrendPoint(bucketStart, leadCount, spend, costPerLead));
        }
        return points;
    }

    private LocalDate nextBucketStart(LocalDate bucketStart, Granularity granularity) {
        return switch (granularity) {
            case DAY -> bucketStart.plusDays(1);
            case WEEK -> bucketStart.plusWeeks(1);
            case MONTH -> bucketStart.plusMonths(1);
        };
    }

    private boolean inBucket(LocalDate date, LocalDate bucketStart, LocalDate bucketEnd) {
        return !date.isBefore(bucketStart) && date.isBefore(bucketEnd);
    }

    private LeadAnalyticsResponse.SpeedToLead buildSpeedToLead(List<Lead> leads) {
        List<Double> hoursList = leads.stream()
                .filter(l -> l.getFirstContactedAt() != null && l.getCreatedAt() != null)
                .map(l -> ChronoUnit.MINUTES.between(l.getCreatedAt(), l.getFirstContactedAt()) / 60.0)
                .sorted()
                .collect(Collectors.toList());

        if (hoursList.isEmpty()) {
            return new LeadAnalyticsResponse.SpeedToLead(null, null, 0);
        }

        double avg = hoursList.stream().mapToDouble(Double::doubleValue).average().orElse(0);
        return new LeadAnalyticsResponse.SpeedToLead(round1(avg), round1(median(hoursList)), hoursList.size());
    }

    // Average/median time spent in each non-terminal stage, built by walking each lead's own
    // ordered stage-transition history: lead.createdAt is the implicit start of NEW (no history
    // row needed for that), and each history row both closes the previous period and opens the
    // next. A lead with no transitions yet is simply "still in NEW since createdAt".
    private List<LeadAnalyticsResponse.StageVelocity> buildStageVelocity(List<Lead> leads, List<LeadStageHistory> history) {
        Map<UUID, List<LeadStageHistory>> historyByLead = history.stream()
                .collect(Collectors.groupingBy(h -> h.getLead().getId()));

        Map<Lead.LeadStage, List<Double>> completedHoursByStage = new EnumMap<>(Lead.LeadStage.class);
        Map<Lead.LeadStage, List<Double>> stuckHoursByStage = new EnumMap<>(Lead.LeadStage.class);
        LocalDateTime now = LocalDateTime.now();

        for (Lead lead : leads) {
            if (lead.getCreatedAt() == null) {
                continue;
            }
            List<LeadStageHistory> transitions = historyByLead.getOrDefault(lead.getId(), List.of()).stream()
                    .sorted(Comparator.comparing(LeadStageHistory::getTransitionedAt))
                    .collect(Collectors.toList());

            Lead.LeadStage currentStage = Lead.LeadStage.NEW;
            LocalDateTime currentStart = lead.getCreatedAt();
            for (LeadStageHistory h : transitions) {
                double hours = ChronoUnit.MINUTES.between(currentStart, h.getTransitionedAt()) / 60.0;
                completedHoursByStage.computeIfAbsent(currentStage, k -> new ArrayList<>()).add(hours);
                currentStage = h.getToStage();
                currentStart = h.getTransitionedAt();
            }
            if (NON_TERMINAL_STAGES.contains(currentStage)) {
                double hours = ChronoUnit.MINUTES.between(currentStart, now) / 60.0;
                stuckHoursByStage.computeIfAbsent(currentStage, k -> new ArrayList<>()).add(hours);
            }
        }

        List<LeadAnalyticsResponse.StageVelocity> result = new ArrayList<>();
        for (Lead.LeadStage stage : NON_TERMINAL_STAGES) {
            List<Double> completed = completedHoursByStage.getOrDefault(stage, List.of()).stream()
                    .sorted().collect(Collectors.toList());
            List<Double> stuck = stuckHoursByStage.getOrDefault(stage, List.of());

            Double avg = completed.isEmpty() ? null : round1(completed.stream().mapToDouble(Double::doubleValue).average().orElse(0));
            Double median = completed.isEmpty() ? null : round1(median(completed));
            Double oldestStuck = stuck.isEmpty() ? null : round1(stuck.stream().max(Double::compareTo).orElse(0.0));

            result.add(new LeadAnalyticsResponse.StageVelocity(
                    stage.name(), avg, median, completed.size(), stuck.size(), oldestStuck));
        }
        return result;
    }

    private double median(List<Double> sortedValues) {
        int size = sortedValues.size();
        return size % 2 == 0
                ? (sortedValues.get(size / 2 - 1) + sortedValues.get(size / 2)) / 2.0
                : sortedValues.get(size / 2);
    }

    private Double round1(double value) {
        return Math.round(value * 10) / 10.0;
    }

    private List<LeadAnalyticsResponse.QualityCount> buildQualityBreakdown(List<Lead> leads) {
        Map<Lead.QualityFlag, Long> counts = leads.stream()
                .collect(Collectors.groupingBy(Lead::getQualityFlag, Collectors.counting()));
        List<LeadAnalyticsResponse.QualityCount> result = new ArrayList<>();
        for (Lead.QualityFlag flag : Lead.QualityFlag.values()) {
            result.add(new LeadAnalyticsResponse.QualityCount(flag.name(), counts.getOrDefault(flag, 0L)));
        }
        return result;
    }

    // Only among leads actually marked LOST in the selected period - "UNSPECIFIED" covers LOST
    // leads with no reason recorded yet (every lead LOST before this field existed, plus any
    // marked LOST without filling it in).
    private List<LeadAnalyticsResponse.LostReasonCount> buildLostReasonBreakdown(List<Lead> leads) {
        List<Lead> lostLeads = leads.stream()
                .filter(l -> l.getStage() == Lead.LeadStage.LOST)
                .collect(Collectors.toList());
        Map<Lead.LostReason, Long> counts = lostLeads.stream()
                .filter(l -> l.getLostReason() != null)
                .collect(Collectors.groupingBy(Lead::getLostReason, Collectors.counting()));
        long unspecified = lostLeads.stream().filter(l -> l.getLostReason() == null).count();

        List<LeadAnalyticsResponse.LostReasonCount> result = new ArrayList<>();
        for (Lead.LostReason reason : Lead.LostReason.values()) {
            result.add(new LeadAnalyticsResponse.LostReasonCount(reason.name(), counts.getOrDefault(reason, 0L)));
        }
        result.add(new LeadAnalyticsResponse.LostReasonCount("UNSPECIFIED", unspecified));
        return result;
    }

    // ADMIN sees every workspace; a CLIENT only their own; a MEDIA_BUYER only a workspace
    // they're actually assigned to in that specific role - matches LeadService's own
    // access rule rather than introducing a separate one.
    private void assertCanAccessAnalytics(UUID workspaceId) {
        UserPrincipal principal = (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        if (principal.getRole() == User.Role.ADMIN) {
            return;
        }
        if (principal.getRole() == User.Role.CLIENT && workspaceId.equals(principal.getWorkspaceId())) {
            return;
        }
        if (principal.getRole() == User.Role.MEDIA_BUYER) {
            boolean assigned = assignmentRepository.findByWorkspaceIdAndRole(workspaceId, "MEDIA_BUYER")
                    .stream()
                    .anyMatch(a -> a.getEmployee().getId().equals(principal.getId()));
            if (assigned) {
                return;
            }
        }
        throw new AccessDeniedException("Not authorized for this workspace's analytics");
    }
}
