package com.skybook;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class SkyBookApplication {

    public static void main(String[] args) {
        SpringApplication.run(SkyBookApplication.class, args);
    }
}