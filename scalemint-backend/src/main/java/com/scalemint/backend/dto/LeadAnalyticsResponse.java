package com.scalemint.backend.dto;

import lombok.Getter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Getter
public class LeadAnalyticsResponse {

    private final LocalDate startDate;
    private final LocalDate endDate;
    private final List<StageCount> funnel;
    private final List<TrendPoint> trend;
    private final SpeedToLead speedToLead;
    private final List<QualityCount> qualityBreakdown;
    private final List<StageVelocity> stageVelocity;
    private final List<LostReasonCount> lostReasonBreakdown;

    public LeadAnalyticsResponse(LocalDate startDate, LocalDate endDate, List<StageCount> funnel, List<TrendPoint> trend,
                                  SpeedToLead speedToLead, List<QualityCount> qualityBreakdown, List<StageVelocity> stageVelocity,
                                  List<LostReasonCount> lostReasonBreakdown) {
        this.startDate = startDate;
        this.endDate = endDate;
        this.funnel = funnel;
        this.trend = trend;
        this.speedToLead = speedToLead;
        this.qualityBreakdown = qualityBreakdown;
        this.stageVelocity = stageVelocity;
        this.lostReasonBreakdown = lostReasonBreakdown;
    }

    @Getter
    public static class StageCount {
        private final String stage;
        private final long count;

        public StageCount(String stage, long count) {
            this.stage = stage;
            this.count = count;
        }
    }

    @Getter
    public static class TrendPoint {
        private final LocalDate periodStart;
        private final long leadCount;
        private final BigDecimal spend;
        private final BigDecimal costPerLead;

        public TrendPoint(LocalDate periodStart, long leadCount, BigDecimal spend, BigDecimal costPerLead) {
            this.periodStart = periodStart;
            this.leadCount = leadCount;
            this.spend = spend;
            this.costPerLead = costPerLead;
        }
    }

    @Getter
    public static class SpeedToLead {
        // Null when no lead has been contacted yet - nothing to average.
        private final Double avgHours;
        private final Double medianHours;
        private final long sampleSize;

        public SpeedToLead(Double avgHours, Double medianHours, long sampleSize) {
            this.avgHours = avgHours;
            this.medianHours = medianHours;
            this.sampleSize = sampleSize;
        }
    }

    @Getter
    public static class QualityCount {
        private final String qualityFlag;
        private final long count;

        public QualityCount(String qualityFlag, long count) {
            this.qualityFlag = qualityFlag;
            this.count = count;
        }
    }

    @Getter
    public static class StageVelocity {
        private final String stage;
        // Null when no lead has completed this stage yet in the selected period.
        private final Double avgHours;
        private final Double medianHours;
        private final long completedSampleSize;
        // Leads currently sitting in this stage right now - not blended into the average above,
        // since an in-progress stay would bias it low.
        private final long currentlyStuckCount;
        private final Double oldestStuckHours;

        public StageVelocity(String stage, Double avgHours, Double medianHours, long completedSampleSize,
                              long currentlyStuckCount, Double oldestStuckHours) {
            this.stage = stage;
            this.avgHours = avgHours;
            this.medianHours = medianHours;
            this.completedSampleSize = completedSampleSize;
            this.currentlyStuckCount = currentlyStuckCount;
            this.oldestStuckHours = oldestStuckHours;
        }
    }

    @Getter
    public static class LostReasonCount {
        private final String lostReason;
        private final long count;

        public LostReasonCount(String lostReason, long count) {
            this.lostReason = lostReason;
            this.count = count;
        }
    }
}
