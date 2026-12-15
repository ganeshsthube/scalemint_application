package com.scalemint.backend.controller;

import com.scalemint.backend.dto.NotificationResponse;
import com.scalemint.backend.service.NotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationService notificationService;

    @GetMapping
    public List<NotificationResponse> list() {
        return notificationService.listForCurrentUser();
    }

    @PatchMapping("/{notificationId}/read")
    public void markRead(@PathVariable UUID notificationId) {
        notificationService.markRead(notificationId);
    }

    @PatchMapping("/read-all")
    public void markAllRead() {
        notificationService.markAllRead();
    }

    @DeleteMapping("/{notificationId}")
    public void delete(@PathVariable UUID notificationId) {
        notificationService.delete(notificationId);
    }
}
