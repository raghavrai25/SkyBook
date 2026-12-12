package com.skybook.auth.dto;

import com.skybook.user.enums.Role;

public record AuthResponse(String token, String name, String email, Role role) {
}