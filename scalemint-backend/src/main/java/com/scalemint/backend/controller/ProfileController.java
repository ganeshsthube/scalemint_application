package com.scalemint.backend.controller;

import com.scalemint.backend.dto.ChangeMyPasswordRequest;
import com.scalemint.backend.dto.MyProfileResponse;
import com.scalemint.backend.dto.UpdateMyProfileRequest;
import com.scalemint.backend.service.ProfileService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/profile")
@RequiredArgsConstructor
public class ProfileController {

    private final ProfileService profileService;

    @GetMapping("/me")
    public MyProfileResponse getMyProfile() {
        return profileService.getMyProfile();
    }

    @PatchMapping("/me")
    public MyProfileResponse updateMyProfile(@Valid @RequestBody UpdateMyProfileRequest request) {
        return profileService.updateMyProfile(request.getName());
    }

    @PatchMapping("/me/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changeMyPassword(@Valid @RequestBody ChangeMyPasswordRequest request) {
        profileService.changeMyPassword(request.getCurrentPassword(), request.getNewPassword());
    }
}
