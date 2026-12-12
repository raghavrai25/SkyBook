package com.skybook.aircraft.service;

import com.skybook.aircraft.dto.AircraftResponse;
import com.skybook.aircraft.dto.CreateAircraftRequest;
import com.skybook.aircraft.entity.Aircraft;
import com.skybook.aircraft.entity.Seat;
import com.skybook.aircraft.repository.AircraftRepository;
import com.skybook.aircraft.repository.SeatRepository;
import java.util.ArrayList;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AircraftService {

    private static final String[] COLS = {"A", "B", "C", "D", "E", "F"};
    private final AircraftRepository aircraftRepository;
    private final SeatRepository seatRepository;

    public AircraftService(AircraftRepository aircraftRepository, SeatRepository seatRepository) {
        this.aircraftRepository = aircraftRepository;
        this.seatRepository = seatRepository;
    }

    @Transactional
    public AircraftResponse create(CreateAircraftRequest req) {
        String reg = req.registrationNo().trim().toUpperCase();
        if (aircraftRepository.existsByRegistrationNo(reg)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Aircraft already exists: " + reg);
        }
        int capacity = req.rows() * COLS.length;
        Aircraft saved = aircraftRepository.save(new Aircraft(reg, req.model().trim(), capacity));

        List<Seat> seats = new ArrayList<>(capacity);
        for (int r = 1; r <= req.rows(); r++) {
            String travelClass = r <= req.businessRows() ? "BUSINESS" : "ECONOMY";
            for (String col : COLS) {
                String seatType = (col.equals("A") || col.equals("F")) ? "WINDOW"
                        : (col.equals("B") || col.equals("E")) ? "MIDDLE" : "AISLE";
                seats.add(new Seat(saved, r + col, travelClass, seatType));
            }
        }
        seatRepository.saveAll(seats);
        return new AircraftResponse(saved.getId(), saved.getRegistrationNo(), saved.getModel(), saved.getCapacity(), saved.getStatus());
    }

    @Transactional(readOnly = true)
    public List<AircraftResponse> listAll() {
        return aircraftRepository.findAll().stream()
                .map(a -> new AircraftResponse(a.getId(), a.getRegistrationNo(), a.getModel(), a.getCapacity(), a.getStatus()))
                .toList();
    }
}