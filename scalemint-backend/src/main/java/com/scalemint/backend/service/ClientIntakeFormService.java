package com.scalemint.backend.service;

import com.scalemint.backend.dto.ClientIntakeFormResponse;
import com.scalemint.backend.dto.UpdateClientIntakeFormRequest;
import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.ClientIntakeForm;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.BusinessWorkspaceRepository;
import com.scalemint.backend.repository.ClientIntakeFormRepository;
import com.scalemint.backend.repository.WorkspaceAssignmentRepository;
import com.scalemint.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ClientIntakeFormService {

    private static final List<String> ALLOWED_LOGO_EXTENSIONS = List.of(".png", ".jpg", ".jpeg", ".webp");

    private final ClientIntakeFormRepository intakeFormRepository;
    private final BusinessWorkspaceRepository workspaceRepository;
    private final WorkspaceAssignmentRepository assignmentRepository;

    @Value("${app.upload-dir}")
    private String uploadDir;

    public ClientIntakeFormResponse getForWorkspace(UUID workspaceId) {
        assertCanAccessWorkspace(workspaceId);
        ClientIntakeForm form = getOrCreate(workspaceId);
        return new ClientIntakeFormResponse(form);
    }

    public ClientIntakeFormResponse update(UUID workspaceId, UpdateClientIntakeFormRequest request) {
        assertCanAccessWorkspace(workspaceId);
        ClientIntakeForm form = getOrCreate(workspaceId);

        if (request.getLegalBusinessName() != null) form.setLegalBusinessName(blankToNull(request.getLegalBusinessName()));
        if (request.getDbaName() != null) form.setDbaName(blankToNull(request.getDbaName()));
        if (request.getAddress() != null) form.setAddress(blankToNull(request.getAddress()));
        if (request.getPhone() != null) form.setPhone(blankToNull(request.getPhone()));
        if (request.getEmail() != null) form.setEmail(blankToNull(request.getEmail()));
        if (request.getBusinessHours() != null) form.setBusinessHours(blankToNull(request.getBusinessHours()));
        if (request.getServicesOffered() != null) form.setServicesOffered(blankToNull(request.getServicesOffered()));
        if (request.getServiceArea() != null) form.setServiceArea(blankToNull(request.getServiceArea()));
        if (request.getLicenseNumbers() != null) form.setLicenseNumbers(blankToNull(request.getLicenseNumbers()));

        if (request.getBrandColors() != null) form.setBrandColors(blankToNull(request.getBrandColors()));
        if (request.getTagline() != null) form.setTagline(blankToNull(request.getTagline()));

        if (request.getAboutUsContent() != null) form.setAboutUsContent(blankToNull(request.getAboutUsContent()));
        if (request.getTestimonials() != null) form.setTestimonials(blankToNull(request.getTestimonials()));
        if (request.getCtaPreference() != null) form.setCtaPreference(blankToNull(request.getCtaPreference()));
        if (request.getDomainName() != null) form.setDomainName(blankToNull(request.getDomainName()));
        if (request.getExistingSiteUrl() != null) form.setExistingSiteUrl(blankToNull(request.getExistingSiteUrl()));
        if (request.getMediaFolderLink() != null) form.setMediaFolderLink(blankToNull(request.getMediaFolderLink()));

        if (request.getGbpExistingListing() != null) form.setGbpExistingListing(request.getGbpExistingListing());
        if (request.getGbpCategory() != null) form.setGbpCategory(blankToNull(request.getGbpCategory()));
        if (request.getGbpDescription() != null) form.setGbpDescription(blankToNull(request.getGbpDescription()));

        if (request.getDomainAccessStatus() != null) form.setDomainAccessStatus(blankToNull(request.getDomainAccessStatus()));
        if (request.getDomainAccessNotes() != null) form.setDomainAccessNotes(blankToNull(request.getDomainAccessNotes()));
        if (request.getGbpAccessStatus() != null) form.setGbpAccessStatus(blankToNull(request.getGbpAccessStatus()));
        if (request.getGbpAccessNotes() != null) form.setGbpAccessNotes(blankToNull(request.getGbpAccessNotes()));
        if (request.getPublicBusinessName() != null) form.setPublicBusinessName(blankToNull(request.getPublicBusinessName()));
        if (request.getTimeZone() != null) form.setTimeZone(blankToNull(request.getTimeZone()));
        if (request.getLanguages() != null) form.setLanguages(blankToNull(request.getLanguages()));
        if (request.getApprovalContact() != null) form.setApprovalContact(blankToNull(request.getApprovalContact()));
        if (request.getBusinessModel() != null) form.setBusinessModel(blankToNull(request.getBusinessModel()));
        if (request.getPublicAddress() != null) form.setPublicAddress(blankToNull(request.getPublicAddress()));
        if (request.getPriorityService() != null) form.setPriorityService(blankToNull(request.getPriorityService()));
        if (request.getIdealCustomer() != null) form.setIdealCustomer(blankToNull(request.getIdealCustomer()));
        if (request.getExcludedJobs() != null) form.setExcludedJobs(blankToNull(request.getExcludedJobs()));
        if (request.getCapacity() != null) form.setCapacity(blankToNull(request.getCapacity()));
        if (request.getLeadExamples() != null) form.setLeadExamples(blankToNull(request.getLeadExamples()));
        if (request.getBuyingReasons() != null) form.setBuyingReasons(blankToNull(request.getBuyingReasons()));
        if (request.getBookingUrl() != null) form.setBookingUrl(blankToNull(request.getBookingUrl()));
        if (request.getSitePreservation() != null) form.setSitePreservation(blankToNull(request.getSitePreservation()));
        if (request.getPublicationRestrictions() != null) form.setPublicationRestrictions(blankToNull(request.getPublicationRestrictions()));
        if (request.getMapsUrl() != null) form.setMapsUrl(blankToNull(request.getMapsUrl()));
        if (request.getVerificationStatus() != null) form.setVerificationStatus(blankToNull(request.getVerificationStatus()));
        if (request.getHolidayHours() != null) form.setHolidayHours(blankToNull(request.getHolidayHours()));
        if (request.getListingIssues() != null) form.setListingIssues(blankToNull(request.getListingIssues()));
        if (request.getCustomerQuestions() != null) form.setCustomerQuestions(blankToNull(request.getCustomerQuestions()));
        if (request.getSearchConsoleUrl() != null) form.setSearchConsoleUrl(blankToNull(request.getSearchConsoleUrl()));
        if (request.getCampaignOffer() != null) form.setCampaignOffer(blankToNull(request.getCampaignOffer()));
        if (request.getTargetAreas() != null) form.setTargetAreas(blankToNull(request.getTargetAreas()));
        if (request.getExcludedAreas() != null) form.setExcludedAreas(blankToNull(request.getExcludedAreas()));
        if (request.getAdBudget() != null) form.setAdBudget(blankToNull(request.getAdBudget()));
        if (request.getLeadDestination() != null) form.setLeadDestination(blankToNull(request.getLeadDestination()));
        if (request.getQualificationQuestions() != null) form.setQualificationQuestions(blankToNull(request.getQualificationQuestions()));
        if (request.getLeadRecipient() != null) form.setLeadRecipient(blankToNull(request.getLeadRecipient()));
        if (request.getBackupRecipient() != null) form.setBackupRecipient(blankToNull(request.getBackupRecipient()));
        if (request.getResponseWindow() != null) form.setResponseWindow(blankToNull(request.getResponseWindow()));
        if (request.getQualifiedDefinition() != null) form.setQualifiedDefinition(blankToNull(request.getQualifiedDefinition()));
        if (request.getBookedDefinition() != null) form.setBookedDefinition(blankToNull(request.getBookedDefinition()));
        if (request.getWonDefinition() != null) form.setWonDefinition(blankToNull(request.getWonDefinition()));
        if (request.getHostingProvider() != null) form.setHostingProvider(blankToNull(request.getHostingProvider()));
        if (request.getHostingAccessStatus() != null) form.setHostingAccessStatus(blankToNull(request.getHostingAccessStatus()));
        if (request.getMetaAccessStatus() != null) form.setMetaAccessStatus(blankToNull(request.getMetaAccessStatus()));
        if (request.getSearchConsoleAccessStatus() != null) form.setSearchConsoleAccessStatus(blankToNull(request.getSearchConsoleAccessStatus()));
        if (request.getAnalyticsAccessStatus() != null) form.setAnalyticsAccessStatus(blankToNull(request.getAnalyticsAccessStatus()));
        if (request.getSheetAccessStatus() != null) form.setSheetAccessStatus(blankToNull(request.getSheetAccessStatus()));
        if (request.getWebsiteStatus() != null) form.setWebsiteStatus(blankToNull(request.getWebsiteStatus()));
        if (request.getGoogleStatus() != null) form.setGoogleStatus(blankToNull(request.getGoogleStatus()));
        if (request.getAdsStatus() != null) form.setAdsStatus(blankToNull(request.getAdsStatus()));
        if (request.getDiscoveryStatus() != null) form.setDiscoveryStatus(blankToNull(request.getDiscoveryStatus()));
        if (request.getBusinessStatus() != null) form.setBusinessStatus(blankToNull(request.getBusinessStatus()));
        if (request.getLeadTestStatus() != null) form.setLeadTestStatus(blankToNull(request.getLeadTestStatus()));
        if (request.getWebsiteScope() != null) form.setWebsiteScope(blankToNull(request.getWebsiteScope()));
        if (request.getGoogleScope() != null) form.setGoogleScope(blankToNull(request.getGoogleScope()));
        if (request.getAdsScope() != null) form.setAdsScope(blankToNull(request.getAdsScope()));

        ClientIntakeForm saved = intakeFormRepository.save(form);
        return new ClientIntakeFormResponse(saved);
    }

    public ClientIntakeFormResponse uploadLogo(UUID workspaceId, MultipartFile file) {
        assertCanAccessWorkspace(workspaceId);
        ClientIntakeForm form = getOrCreate(workspaceId);

        String originalFilename = file.getOriginalFilename();
        String extension = "";
        if (originalFilename != null && originalFilename.contains(".")) {
            extension = originalFilename.substring(originalFilename.lastIndexOf('.'));
        }
        if (!ALLOWED_LOGO_EXTENSIONS.contains(extension.toLowerCase())) {
            throw new IllegalArgumentException("Logo must be an image file (.png, .jpg, .jpeg, .webp)");
        }
        String storedName = "logo-" + UUID.randomUUID() + extension;

        try {
            Path workspaceDir = Paths.get(uploadDir, workspaceId.toString());
            Files.createDirectories(workspaceDir);
            Path targetPath = workspaceDir.resolve(storedName);
            file.transferTo(targetPath);
            form.setLogoPath(targetPath.toString());
            form.setLogoOriginalFileName(originalFilename);
        } catch (IOException e) {
            throw new IllegalStateException("Failed to store logo", e);
        }

        ClientIntakeForm saved = intakeFormRepository.save(form);
        return new ClientIntakeFormResponse(saved);
    }

    private ClientIntakeForm getOrCreate(UUID workspaceId) {
        return intakeFormRepository.findByWorkspaceId(workspaceId)
                .orElseGet(() -> {
                    BusinessWorkspace workspace = workspaceRepository.findById(workspaceId)
                            .orElseThrow(() -> new EntityNotFoundException("Workspace not found: " + workspaceId));
                    return intakeFormRepository.save(ClientIntakeForm.builder().workspace(workspace).build());
                });
    }

    private String blankToNull(String value) {
        return (value == null || value.isBlank()) ? null : value;
    }

    private void assertCanAccessWorkspace(UUID workspaceId) {
        UserPrincipal principal = currentPrincipal();
        if (principal.getRole() == User.Role.ADMIN) {
            return;
        }
        if (principal.getRole() == User.Role.CLIENT && workspaceId.equals(principal.getWorkspaceId())) {
            return;
        }
        boolean assigned = assignmentRepository.findByEmployeeId(principal.getId()).stream()
                .anyMatch(a -> a.getWorkspace().getId().equals(workspaceId));
        if (assigned) {
            return;
        }
        throw new AccessDeniedException("Not authorized for this workspace's intake form");
    }

    private UserPrincipal currentPrincipal() {
        return (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }
}
