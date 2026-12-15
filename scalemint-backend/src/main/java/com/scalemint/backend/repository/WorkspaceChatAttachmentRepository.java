package com.scalemint.backend.repository;

import com.scalemint.backend.entity.WorkspaceChatAttachment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface WorkspaceChatAttachmentRepository extends JpaRepository<WorkspaceChatAttachment, UUID> {
}
