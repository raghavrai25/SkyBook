package com.skybook.weather;

import com.skybook.airport.entity.Airport;
import com.skybook.airport.repository.AirportRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;

@RestController
@RequestMapping("/api/v1/weather")
public class WeatherController {

    private record CachedWeather(Map<String, Object> payload, Instant fetchedAt) {}
    private record CurrentWeather(Double temperature_2m, Double wind_speed_10m, Integer weather_code) {}
    private record OpenMeteoResponse(CurrentWeather current) {}

    private final AirportRepository airportRepository;
    private final RestClient restClient = RestClient.create();
    private final Map<String, CachedWeather> cache = new ConcurrentHashMap<>();

    public WeatherController(AirportRepository airportRepository) {
        this.airportRepository = airportRepository;
    }

    @GetMapping("/{iata}")
    public Map<String, Object> getLiveWeather(@PathVariable String iata) {
        String code = iata.trim().toUpperCase();
        CachedWeather hit = cache.get(code);
        if (hit != null && Duration.between(hit.fetchedAt(), Instant.now()).toMinutes() < 20) {
            return hit.payload();
        }

        Airport airport = airportRepository.findAll().stream()
                .filter(a -> a.getCode().equalsIgnoreCase(code))
                .findFirst()
                .orElse(null);

        double lat = (airport != null && airport.getLatitude() != null) ? airport.getLatitude() : 28.5562;
        double lon = (airport != null && airport.getLongitude() != null) ? airport.getLongitude() : 77.1000;

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("iata", code);
        result.put("city", airport != null ? airport.getCity() : code);

        try {
            String url = String.format(
                    "https://api.open-meteo.com/v1/forecast?latitude=%.4f&longitude=%.4f&current=temperature_2m,wind_speed_10m,weather_code",
                    lat, lon);
            OpenMeteoResponse resp = restClient.get().uri(url).retrieve().body(OpenMeteoResponse.class);
            CurrentWeather current = resp != null ? resp.current() : null;

            double temp = (current != null && current.temperature_2m() != null) ? current.temperature_2m() : 26.0;
            double wind = (current != null && current.wind_speed_10m() != null) ? current.wind_speed_10m() : 11.0;
            int wmo = (current != null && current.weather_code() != null) ? current.weather_code() : 1;

            result.put("temperatureC", temp);
            result.put("windKmh", wind);
            result.put("weatherCode", wmo);
            result.put("condition", describeWmo(wmo));
            result.put("adverse", wmo >= 61 || wind >= 32.0);
            result.put("source", "Open-Meteo Live Telemetry");
        } catch (Exception ex) {
            result.put("temperatureC", 25.5);
            result.put("windKmh", 10.5);
            result.put("weatherCode", 1);
            result.put("condition", "Clear Sky");
            result.put("adverse", false);
            result.put("source", "Fallback Telemetry");
        }

        cache.put(code, new CachedWeather(result, Instant.now()));
        return result;
    }

    private String describeWmo(int code) {
        if (code == 0) return "Clear Sky";
        if (code <= 3) return "Partly Cloudy";
        if (code <= 48) return "Haze / Mist";
        if (code <= 67) return "Rain Showers";
        if (code <= 86) return "Heavy Rain";
        return "Thunderstorm";
    }
}
