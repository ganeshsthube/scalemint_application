package com.scalemint.backend.controller;

import com.scalemint.backend.dto.ClientUserResponse;
import com.scalemint.backend.service.ClientUserService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/clients")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class ClientController {

    private final ClientUserService clientUserService;

    @GetMapping
    public List<ClientUserResponse> listAll() {
        return clientUserService.listAll();
    }
}
