package com.scalemint.backend.repository;

import com.scalemint.backend.entity.PrivateChatAttachment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;

public interface PrivateChatAttachmentRepository extends JpaRepository<PrivateChatAttachment, UUID> {}
