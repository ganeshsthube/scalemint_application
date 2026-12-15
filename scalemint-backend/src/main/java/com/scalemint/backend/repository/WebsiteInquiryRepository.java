package com.scalemint.backend.repository;

import com.scalemint.backend.entity.WebsiteInquiry;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.UUID;

public interface WebsiteInquiryRepository extends JpaRepository<WebsiteInquiry, UUID>, JpaSpecificationExecutor<WebsiteInquiry> {
}
