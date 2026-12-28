package com.scalemint.backend.service;

import com.scalemint.backend.dto.WebhookLeadRequest;
import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.Campaign;
import com.scalemint.backend.entity.Lead;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.BusinessWorkspaceRepository;
import com.scalemint.backend.repository.LeadContactAttemptRepository;
import com.scalemint.backend.repository.LeadFollowUpRepository;
import com.scalemint.backend.repository.LeadRepository;
import com.scalemint.backend.repository.LeadStageHistoryRepository;
import com.scalemint.backend.repository.UserRepository;
import com.scalemint.backend.repository.WorkspaceAssignmentRepository;
import com.scalemint.backend.service.LeadService;
import com.scalemint.backend.security.UserPrincipal;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class LeadIntakeMappingTest {
    private final LeadRepository leads = mock(LeadRepository.class);
    private final BusinessWorkspaceRepository workspaces = mock(BusinessWorkspaceRepository.class);
    private final CampaignService campaigns = mock(CampaignService.class);
    private final UserRepository users = mock(UserRepository.class);
    private LeadService service;
    private BusinessWorkspace workspace;

    @BeforeEach
    void setUp() {
        service = new LeadService(mock(LeadIntakeMappingService.class), leads,
                mock(LeadContactAttemptRepository.class), mock(LeadFollowUpRepository.class),
                workspaces, mock(WorkspaceAssignmentRepository.class), mock(LeadNotificationService.class), campaigns,
                mock(LeadStageHistoryRepository.class), mock(NotificationService.class), users);
        workspace = BusinessWorkspace.builder().id(UUID.randomUUID()).businessName("Intake test workspace").build();
        User admin = User.builder().id(UUID.randomUUID()).email("admin@example.test").role(User.Role.ADMIN).build();
        UserPrincipal principal = new UserPrincipal(admin);
        SecurityContextHolder.getContext().setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                principal, null, principal.getAuthorities()));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void metaExportHeadersSuggestCanonicalFieldsAndKeepQuestionHeadersUnmapped() {
        var mapping = LeadIntakeFieldMapper.suggest(List.of("id", "created_time", "full_name", "email",
                "phone_number", "campaign_name", "Are you currently insured?", "Best time to call", "utm_source"));

        assertEquals("id", mapping.get("externalLeadId"));
        assertEquals("created_time", mapping.get("sourceSubmittedAt"));
        assertEquals("full_name", mapping.get("name"));
        assertEquals("email", mapping.get("email"));
        assertEquals("phone_number", mapping.get("phone"));
        assertEquals("campaign_name", mapping.get("campaignName"));
        assertEquals("Are you currently insured?", mapping.get("currentlyInsured"));
        assertEquals("utm_source", mapping.get("utmSource"));
        assertFalse(mapping.containsValue("Best time to call"));
    }

    @Test
    void csvPreviewReportsSamplesDuplicatesAndUnmappedFormQuestions() {
        var file = new MockMultipartFile("file", "meta.csv", "text/csv",
                ("id,created_time,full_name,email,phone_number,campaign_name,Best time to call\n"
                        + "lead-1,2026-12-21T10:30:00Z,Jordan Lee,jordan@example.test,+15550123456,Life cover,Afternoon\n")
                        .getBytes(StandardCharsets.UTF_8));

        var preview = service.previewCsv(workspace.getId(), Lead.LeadSource.META, file);

        assertEquals(1, preview.getRowCount());
        assertEquals(0, preview.getRowsMissingContact());
        assertEquals("full_name", preview.getSuggestedMappings().get("name"));
        assertEquals("Best time to call", preview.getUnmappedHeaders().get(0));
        assertEquals("Afternoon", preview.getSampleRows().get(0).get("Best time to call"));
    }

    @Test
    void csvImportSavesMappedAndCustomAnswers() {
        when(workspaces.findById(workspace.getId())).thenReturn(Optional.of(workspace));
        when(campaigns.resolveOrCreate(eq(workspace.getId()), anyString(), eq(Lead.LeadSource.META)))
                .thenReturn(Campaign.builder().workspace(workspace).name("Life cover").build());
        when(leads.saveAll(anyList())).thenAnswer(invocation -> invocation.getArgument(0));
        TransactionSynchronizationManager.initSynchronization();
        var file = new MockMultipartFile("file", "meta.csv", "text/csv",
                ("id,created_time,full_name,email,phone_number,campaign_name,currently_insured,Best time to call,utm_source\n"
                        + "lead-1,2026-12-21T10:30:00Z,Jordan Lee,jordan@example.test,+15550123456,Life cover,No,Afternoon,facebook\n")
                        .getBytes(StandardCharsets.UTF_8));

        var result = service.importCsv(workspace.getId(), Lead.LeadSource.META, file, null, Map.of());

        assertEquals(1, result.getImported());
        assertEquals(1, result.getCustomFieldsSaved());
        var saved = org.mockito.ArgumentCaptor.forClass(List.class);
        verify(leads).saveAll(saved.capture());
        Lead lead = (Lead) saved.getValue().get(0);
        assertEquals("No", lead.getCurrentlyInsured());
        assertEquals("Afternoon", lead.getCustomFields().get("Best time to call"));
        assertEquals("facebook", lead.getAttribution().get("utmSource"));
        assertEquals(Instant.parse("2026-12-21T10:30:00Z"), lead.getSourceSubmittedAt());
    }

    @Test
    void websiteWebhookStoresExtraAnswersAndReturnsExistingLeadOnRetry() {
        String key = "a".repeat(64);
        String submissionId = "form-submission-123";
        when(workspaces.findByWebhookKey(key)).thenReturn(Optional.of(workspace));
        when(campaigns.resolveOrCreate(eq(workspace.getId()), eq("Website quote form"), eq(Lead.LeadSource.WEBSITE)))
                .thenReturn(Campaign.builder().workspace(workspace).name("Website quote form").build());
        when(leads.findByWorkspaceIdAndSourceAndExternalLeadId(workspace.getId(), Lead.LeadSource.WEBSITE, submissionId))
                .thenReturn(Optional.empty(), Optional.of(Lead.builder().workspace(workspace).name("Jordan Lee")
                        .source(Lead.LeadSource.WEBSITE).externalLeadId(submissionId).customFields(Map.of("Coverage", "$500k"))
                        .attribution(Map.of("utmSource", "google")).build()));
        when(leads.save(any(Lead.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(users.findByWorkspaceIdAndRole(workspace.getId(), User.Role.CLIENT)).thenReturn(Optional.empty());
        TransactionSynchronizationManager.initSynchronization();
        WebhookLeadRequest request = new WebhookLeadRequest();
        request.setName("Jordan Lee");
        request.setEmail("jordan@example.test");
        request.setSubmissionId(submissionId);
        request.setCampaignName("Website quote form");
        request.setCustomFields(Map.of("Coverage", "$500k"));
        request.setAttribution(Map.of("utmSource", "google"));

        var first = service.createFromWebhook(key, request);
        var retry = service.createFromWebhook(key, request);

        assertEquals("$500k", first.getCustomFields().get("Coverage"));
        assertEquals("google", first.getAttribution().get("utmSource"));
        org.mockito.ArgumentCaptor<Lead> saved = org.mockito.ArgumentCaptor.forClass(Lead.class);
        verify(leads).save(saved.capture());
        assertEquals(submissionId, saved.getValue().getExternalLeadId());
        assertEquals("Jordan Lee", retry.getName());
        verify(leads, times(1)).save(any(Lead.class));
    }
}
