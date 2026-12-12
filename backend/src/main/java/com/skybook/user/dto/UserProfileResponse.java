package com.skybook.user.dto;

import com.skybook.user.enums.Role;

public record UserProfileResponse(Long id, String name, String email, Role role) {
}