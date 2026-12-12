package com.skybook.aircraft.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "aircraft")
public class Aircraft {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "registration_no", nullable = false, unique = true, length = 30)
    private String registrationNo;

    @Column(nullable = false, length = 80)
    private String model;

    @Column(nullable = false)
    private int capacity;

    @Column(nullable = false, length = 20)
    private String status = "ACTIVE";

    protected Aircraft() {}

    public Aircraft(String registrationNo, String model, int capacity) {
        this.registrationNo = registrationNo;
        this.model = model;
        this.capacity = capacity;
        this.status = "ACTIVE";
    }

    public Long getId() { return id; }
    public String getRegistrationNo() { return registrationNo; }
    public String getModel() { return model; }
    public int getCapacity() { return capacity; }
    public String getStatus() { return status; }
}