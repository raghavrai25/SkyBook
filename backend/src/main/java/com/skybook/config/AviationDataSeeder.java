package com.skybook.config;

import com.skybook.aircraft.dto.CreateAircraftRequest;
import com.skybook.aircraft.entity.Aircraft;
import com.skybook.aircraft.repository.AircraftRepository;
import com.skybook.aircraft.service.AircraftService;
import com.skybook.airport.entity.Airport;
import com.skybook.airport.repository.AirportRepository;
import com.skybook.flight.dto.CreateFlightRequest;
import com.skybook.flight.dto.CreateInstanceRequest;
import com.skybook.flight.entity.Flight;
import com.skybook.flight.entity.FlightSeat;
import com.skybook.flight.repository.FlightInstanceRepository;
import com.skybook.flight.repository.FlightRepository;
import com.skybook.flight.repository.FlightSeatRepository;
import com.skybook.flight.service.FlightService;
import com.skybook.user.entity.User;
import com.skybook.user.enums.Role;
import com.skybook.user.repository.UserRepository;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
@Order(2)
public class AviationDataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(AviationDataSeeder.class);
    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private static final String OUR_AIRPORTS_CSV =
            "https://raw.githubusercontent.com/davidmeggitt/ourairports-data/main/airports.csv";

    private static final Set<String> HUB_CODES = Set.of(
            "DEL", "BOM", "BLR", "HYD", "GOI", "CCU", "MAA", "AMD", "PNQ", "COK", "JAI", "LKO"
    );

    private final AirportRepository airportRepository;
    private final AircraftRepository aircraftRepository;
    private final AircraftService aircraftService;
    private final FlightRepository flightRepository;
    private final FlightInstanceRepository instanceRepository;
    private final FlightSeatRepository flightSeatRepository;
    private final FlightService flightService;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public AviationDataSeeder(
            AirportRepository airportRepository,
            AircraftRepository aircraftRepository,
            AircraftService aircraftService,
            FlightRepository flightRepository,
            FlightInstanceRepository instanceRepository,
            FlightSeatRepository flightSeatRepository,
            FlightService flightService,
            UserRepository userRepository,
            PasswordEncoder passwordEncoder) {
        this.airportRepository = airportRepository;
        this.aircraftRepository = aircraftRepository;
        this.aircraftService = aircraftService;
        this.flightRepository = flightRepository;
        this.instanceRepository = instanceRepository;
        this.flightSeatRepository = flightSeatRepository;
        this.flightService = flightService;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(String... args) {
        seedDemoUsers();
        Map<String, Airport> airports = syncIndianAirports();
        List<Aircraft> fleet = ensureFleet();
        Map<String, Flight> routes = ensureRoutes(airports);
        seedRolling14DaySchedule(routes, fleet);
    }

    private void seedDemoUsers() {
        if (!userRepository.existsByEmail("raghav@skybook.in")) {
            userRepository.save(new User(
                    "Raghav Rai",
                    "raghav@skybook.in",
                    passwordEncoder.encode("password123"),
                    Role.PASSENGER));
        }
    }

    private Map<String, Airport> syncIndianAirports() {
        Map<String, Airport> map = new HashMap<>();
        for (Airport a : airportRepository.findAll()) {
            map.put(a.getCode(), a);
        }

        // Try syncing live Indian commercial airports + real coordinates from OurAirports dataset
        try {
            HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(6)).build();
            HttpRequest req = HttpRequest.newBuilder(URI.create(OUR_AIRPORTS_CSV))
                    .timeout(Duration.ofSeconds(10))
                    .GET()
                    .build();
            HttpResponse<java.io.InputStream> resp = client.send(req, HttpResponse.BodyHandlers.ofInputStream());

            if (resp.statusCode() == 200) {
                int synced = 0;
                try (BufferedReader br = new BufferedReader(new InputStreamReader(resp.body(), StandardCharsets.UTF_8))) {
                    String header = br.readLine(); // skip header
                    String line;
                    while ((line = br.readLine()) != null) {
                        if (!line.contains(",\"IN\",")) continue;
                        List<String> cols = parseCsvLine(line);
                        if (cols.size() <= 13) continue;
                        String type = cols.get(2);
                        String name = cols.get(3);
                        double lat = Double.parseDouble(cols.get(4));
                        double lon = Double.parseDouble(cols.get(5));
                        String city = cols.get(10);
                        String iata = cols.get(13).trim().toUpperCase();

                        if (iata.length() == 3 && HUB_CODES.contains(iata)
                                && (type.equals("large_airport") || type.equals("medium_airport"))) {
                            Airport existing = map.get(iata);
                            if (existing == null) {
                                Airport saved = airportRepository.save(
                                        new Airport(iata, name, city.isBlank() ? iata : city, lat, lon));
                                map.put(iata, saved);
                                synced++;
                            } else if (existing.getLatitude() == null || existing.getLongitude() == null) {
                                existing.setLatitude(lat);
                                existing.setLongitude(lon);
                                airportRepository.save(existing);
                            }
                        }
                    }
                }
                log.info("Synced {} Indian hub airports with real coordinates from OurAirports.", synced);
            }
        } catch (Exception ex) {
            log.warn("OurAirports network sync skipped ({}), using reliable built-in coordinates.", ex.getMessage());
        }

        // Built-in coordinate fallback so map & weather always have exact lat/lng
        record HubSeed(String code, String name, String city, double lat, double lon) {}
        List<HubSeed> fallback = List.of(
                new HubSeed("DEL", "Indira Gandhi International Airport", "New Delhi", 28.5562, 77.1000),
                new HubSeed("BOM", "Chhatrapati Shivaji Maharaj Intl", "Mumbai", 19.0896, 72.8656),
                new HubSeed("BLR", "Kempegowda International Airport", "Bengaluru", 13.1986, 77.7066),
                new HubSeed("HYD", "Rajiv Gandhi International Airport", "Hyderabad", 17.2403, 78.4294),
                new HubSeed("GOI", "Manohar International Airport", "Goa", 15.3808, 73.8314),
                new HubSeed("CCU", "Netaji Subhas Chandra Bose Intl", "Kolkata", 22.6547, 88.4467),
                new HubSeed("MAA", "Chennai International Airport", "Chennai", 12.9941, 80.1709),
                new HubSeed("AMD", "Sardar Vallabhbhai Patel Intl", "Ahmedabad", 23.0772, 72.6347)
        );

        for (HubSeed h : fallback) {
            Airport existing = map.get(h.code());
            if (existing == null) {
                map.put(h.code(), airportRepository.save(new Airport(h.code(), h.name(), h.city(), h.lat(), h.lon())));
            } else if (existing.getLatitude() == null || existing.getLongitude() == null) {
                existing.setLatitude(h.lat());
                existing.setLongitude(h.lon());
                airportRepository.save(existing);
            }
        }
        return map;
    }

    private List<Aircraft> ensureFleet() {
        if (aircraftRepository.count() == 0) {
            aircraftService.create(new CreateAircraftRequest("VT-SKA", "Airbus A320neo", 6, 1));
            aircraftService.create(new CreateAircraftRequest("VT-SKB", "Boeing 737 MAX 8", 6, 1));
            aircraftService.create(new CreateAircraftRequest("VT-SKC", "Airbus A321neo", 7, 2));
        }
        return aircraftRepository.findAll();
    }

    private Map<String, Flight> ensureRoutes(Map<String, Airport> airports) {
        Map<String, Flight> map = new HashMap<>();
        for (Flight f : flightRepository.findAll()) {
            map.put(f.getFlightNumber(), f);
        }

        record RouteSeed(String num, String src, String dst) {}
        List<RouteSeed> specs = List.of(
                new RouteSeed("SB101", "DEL", "BOM"),
                new RouteSeed("SB103", "DEL", "BOM"),
                new RouteSeed("SB105", "DEL", "BOM"),
                new RouteSeed("SB102", "BOM", "DEL"),
                new RouteSeed("SB201", "BOM", "BLR"),
                new RouteSeed("SB203", "BOM", "BLR"),
                new RouteSeed("SB202", "BLR", "BOM"),
                new RouteSeed("SB301", "DEL", "BLR"),
                new RouteSeed("SB302", "BLR", "DEL"),
                new RouteSeed("SB401", "DEL", "GOI"),
                new RouteSeed("SB402", "BOM", "GOI"),
                new RouteSeed("SB501", "DEL", "HYD"),
                new RouteSeed("SB502", "HYD", "BLR"),
                new RouteSeed("SB601", "DEL", "CCU"),
                new RouteSeed("SB602", "CCU", "BLR")
        );

        for (RouteSeed r : specs) {
            if (!map.containsKey(r.num()) && airports.containsKey(r.src()) && airports.containsKey(r.dst())) {
                Flight created = flightService.createFlight(
                        new CreateFlightRequest(r.num(), airports.get(r.src()).getId(), airports.get(r.dst()).getId()));
                map.put(r.num(), created);
            }
        }
        return map;
    }

    private void seedRolling14DaySchedule(Map<String, Flight> routes, List<Aircraft> fleet) {
        if (fleet.isEmpty()) return;
        LocalDate today = LocalDate.now(IST);

        record DailySlot(String flightNum, int depHour, int depMin, int durationMins, int baseFare, int aircraftIdx) {}
        List<DailySlot> slots = List.of(
                new DailySlot("SB101", 7, 15, 130, 4699, 0),
                new DailySlot("SB103", 12, 30, 135, 5299, 1),
                new DailySlot("SB105", 19, 45, 130, 6199, 2),
                new DailySlot("SB102", 9, 30, 130, 4899, 0),
                new DailySlot("SB201", 10, 45, 105, 3899, 1), // Connects cleanly with SB101 (arr 09:25 -> dep 10:45 = 80m layover!)
                new DailySlot("SB203", 16, 15, 105, 4299, 2), // Connects with SB103 (arr 14:45 -> dep 16:15 = 90m layover!)
                new DailySlot("SB202", 14, 0, 105, 3999, 1),
                new DailySlot("SB301", 8, 30, 165, 5899, 2),
                new DailySlot("SB302", 17, 10, 165, 5699, 0),
                new DailySlot("SB401", 11, 20, 150, 5199, 1),
                new DailySlot("SB402", 13, 15, 75, 3199, 0),
                new DailySlot("SB501", 8, 0, 135, 4499, 0),
                new DailySlot("SB502", 11, 45, 75, 2999, 1),  // Connects with SB501 (arr 10:15 -> dep 11:45 = 90m layover!)
                new DailySlot("SB601", 9, 0, 140, 4799, 2),
                new DailySlot("SB602", 13, 0, 155, 4999, 0)  // Connects with SB601 (arr 11:20 -> dep 13:00 = 100m layover!)
        );

        int scheduledCount = 0;
        for (int dayOffset = 0; dayOffset < 14; dayOffset++) {
            LocalDate date = today.plusDays(dayOffset);
            OffsetDateTime dayStart = date.atStartOfDay(IST).toOffsetDateTime();
            OffsetDateTime dayEnd = date.plusDays(1).atStartOfDay(IST).toOffsetDateTime();

            // Dynamic demand surge: flights departing sooner are slightly pricier
            BigDecimal demandAdder = BigDecimal.valueOf(Math.max(0, (7 - dayOffset) * 180L));

            for (DailySlot slot : slots) {
                Flight flight = routes.get(slot.flightNum());
                if (flight == null) continue;

                boolean alreadyScheduled = !instanceRepository.searchDirect(
                        flight.getSource().getCode(), flight.getDestination().getCode(), dayStart, dayEnd)
                        .stream()
                        .filter(fi -> fi.getFlight().getFlightNumber().equals(slot.flightNum()))
                        .toList()
                        .isEmpty();

                if (alreadyScheduled) continue;

                OffsetDateTime dep = date.atTime(LocalTime.of(slot.depHour(), slot.depMin())).atZone(IST).toOffsetDateTime();
                OffsetDateTime arr = dep.plusMinutes(slot.durationMins());
                BigDecimal fare = BigDecimal.valueOf(slot.baseFare()).add(demandAdder);
                Aircraft aircraft = fleet.get(slot.aircraftIdx() % fleet.size());

                var created = flightService.scheduleInstance(
                        new CreateInstanceRequest(flight.getId(), aircraft.getId(), dep, arr, fare));

                // Pre-book a few seats on near-term flights so seat map & ML occupancy feel realistic
                if (dayOffset <= 3) {
                    List<FlightSeat> inv = flightSeatRepository.findByInstanceIdOrderByIdAsc(created.id());
                    for (int i = 0; i < Math.min(6, inv.size()); i += 2) {
                        inv.get(i).setStatus("BOOKED");
                    }
                    flightSeatRepository.saveAll(inv);
                }
                scheduledCount++;
            }
        }
        if (scheduledCount > 0) {
            log.info("Auto-seeded {} rolling flight instances across the next 14 days.", scheduledCount);
        }
    }

    private List<String> parseCsvLine(String line) {
        List<String> result = new ArrayList<>();
        StringBuilder sb = new StringBuilder();
        boolean inQuotes = false;
        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (c == '"') {
                inQuotes = !inQuotes;
            } else if (c == ',' && !inQuotes) {
                result.add(sb.toString());
                sb.setLength(0);
            } else {
                sb.append(c);
            }
        }
        result.add(sb.toString());
        return result;
    }
}