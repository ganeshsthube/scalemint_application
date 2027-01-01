package com.scalemint.backend.service;

import com.scalemint.backend.dto.SignaturePlacementRequest;
import com.scalemint.backend.entity.BusinessWorkspace;
import com.scalemint.backend.entity.ChecklistItem;
import com.scalemint.backend.entity.Contract;
import com.scalemint.backend.entity.User;
import com.scalemint.backend.repository.BusinessWorkspaceRepository;
import com.scalemint.backend.repository.ChecklistItemRepository;
import com.scalemint.backend.repository.ContractRepository;
import com.scalemint.backend.repository.TrialRepository;
import com.scalemint.backend.repository.UserRepository;
import com.scalemint.backend.repository.WorkspaceAssignmentRepository;
import com.scalemint.backend.security.UserPrincipal;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

class ContractServiceTest {
    private final ContractRepository contracts = mock(ContractRepository.class);
    private final ChecklistItemRepository items = mock(ChecklistItemRepository.class);
    private final DocumentSigningService documents = mock(DocumentSigningService.class);
    private final TrialRepository trials = mock(TrialRepository.class);
    private final ContractService service = new ContractService(contracts, mock(BusinessWorkspaceRepository.class),
            items, mock(UserRepository.class), trials, mock(WorkspaceAssignmentRepository.class), documents,
            mock(WorkspaceLifecycleService.class), mock(FileStorage.class));

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void paidAgreementCannotBeSignedBeforeTrialConversion() {
        Contract contract = contractForCurrentClient(Contract.ContractStatus.SENT, ChecklistItem.ItemStatus.PENDING);

        assertThrows(IllegalArgumentException.class, () -> service.sign(contract.getId(), "Client",
                List.of(mock(SignaturePlacementRequest.class)), "127.0.0.1"));

        assertEquals(Contract.ContractStatus.SENT, contract.getStatus());
        verify(contracts, never()).save(any());
        verifyNoInteractions(documents, items);
        verify(trials).findByWorkspaceId(contract.getWorkspace().getId());
    }

    @Test
    void repeatingCompletedSignatureDoesNotRewriteIt() {
        Contract contract = contractForCurrentClient(Contract.ContractStatus.SIGNED, ChecklistItem.ItemStatus.DONE);
        contract.setSignedByName("Original signer");

        var repeated = service.sign(contract.getId(), "Retried signer", List.of(), "127.0.0.1");

        assertEquals("Original signer", repeated.getSignedByName());
        verify(contracts, never()).save(any());
        verifyNoInteractions(documents, items, trials);
    }

    private Contract contractForCurrentClient(Contract.ContractStatus contractStatus, ChecklistItem.ItemStatus itemStatus) {
        BusinessWorkspace workspace = BusinessWorkspace.builder().id(UUID.randomUUID()).build();
        User user = User.builder().id(UUID.randomUUID()).role(User.Role.CLIENT).workspace(workspace).build();
        UserPrincipal principal = new UserPrincipal(user);
        SecurityContextHolder.getContext().setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                principal, null, principal.getAuthorities()));
        ChecklistItem item = ChecklistItem.builder().workspace(workspace).status(itemStatus).build();
        Contract contract = Contract.builder().id(UUID.randomUUID()).workspace(workspace)
                .checklistItem(item).contractType(Contract.ContractType.PARTNERSHIP_AGREEMENT)
                .status(contractStatus).build();
        when(contracts.findForSigning(contract.getId())).thenReturn(Optional.of(contract));
        return contract;
    }
}
