package com.skybook.aircraft.repository;

import com.skybook.aircraft.entity.Aircraft;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AircraftRepository extends JpaRepository<Aircraft, Long> {
    boolean existsByRegistrationNo(String registrationNo);
}