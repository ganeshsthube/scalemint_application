package com.scalemint.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "website_inquiries")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Getter
public class WebsiteInquiry {
    @Id
    @GeneratedValue
    private UUID id;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(nullable = false, length = 254)
    private String email;

    @Column(nullable = false, length = 150)
    private String business;

    @Column(length = 40)
    private String phone;

    @Column(nullable = false, length = 40)
    private String service;

    @Column(length = 2000)
    private String message;

    @Column(nullable = false)
    private Instant createdAt;

    public WebsiteInquiry(String name, String email, String business, String phone,
                          String service, String message) {
        this.name = name.strip();
        this.email = email.strip();
        this.business = business.strip();
        this.phone = phone == null ? null : phone.strip();
        this.service = service;
        this.message = message == null ? null : message.strip();
        this.createdAt = Instant.now();
    }
}
