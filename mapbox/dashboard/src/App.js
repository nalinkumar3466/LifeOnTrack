import React, { useEffect, useState, useCallback } from "react";
import mapboxgl from "mapbox-gl";
import MapboxGeocoder from "@mapbox/mapbox-gl-geocoder";
import "@mapbox/mapbox-gl-geocoder/lib/mapbox-gl-geocoder.css";
import "mapbox-gl/dist/mapbox-gl.css";
import "./App.css";
import logo from "./WhatsApp Image 2025-01-28 at 3.16.52 PM.jpeg";
import { getDistance } from "./utils";
import hospitalsData from "./hospitals.json";

mapboxgl.accessToken = "pk.eyJ1IjoibmFsaW5zcmVjIiwiYSI6ImNtNmczc2d5aTBjNTUydnM5MGpvOHI1NWUifQ.dd0uxlh_u9iYcft6ZB7btw";

const App = () => {
  const [map, setMap] = useState(null);
  const [origin, setOrigin] = useState(null);
  const [destination, setDestination] = useState(null);
  const [routes, setRoutes] = useState([]);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [routeInstructions, setRouteInstructions] = useState([]);
  const [nearestHospital, setNearestHospital] = useState(null);
  const [hospitalsNearOrigin, setHospitalsNearOrigin] = useState([]);

  const displayRoutesOnMap = useCallback(
    (routes) => {
      routes.forEach((route, index) => {
        const routeGeoJSON = {
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              geometry: route.geometry,
              properties: {},
            },
          ],
        };

        map.addLayer({
          id: `route-${index}`,
          type: "line",
          source: {
            type: "geojson",
            data: routeGeoJSON,
          },
          paint: {
            "line-width": 5,
            "line-color": index === 0 ? "#007cbf" : "#ff7f00",
            "line-opacity": index === 0 ? 0.8 : 0.5,
          },
        });

        map.on("click", `route-${index}`, () => {
          setSelectedRoute(route);
          highlightSelectedRoute(index);
          extractRouteInstructions(route);
          sendRouteNotification(route, index === 0 ? "+919715134660" : "+919994589355");
          findNearestHospital(route);
        });
      });
    },
    [map]
  );

  const fetchRoutes = useCallback(
    async (origin, destination) => {
      const url = `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${origin[0]},${origin[1]};${destination[0]},${destination[1]}?alternatives=true&geometries=geojson&steps=true&access_token=${mapboxgl.accessToken}`;
      try {
        const response = await fetch(url);
        const data = await response.json();

        if (data.routes && data.routes.length > 0) {
          setRoutes(data.routes);
          displayRoutesOnMap(data.routes);
        }
      } catch (error) {
        console.error("Error fetching routes:", error);
      }
    },
    [displayRoutesOnMap]
  );

  useEffect(() => {
    const mapInstance = new mapboxgl.Map({
      container: "map",
      style: "mapbox://styles/mapbox/traffic-day-v2",
      center: [-74.5, 40],
      zoom: 9,
    });

    setMap(mapInstance);

    const originGeocoder = new MapboxGeocoder({
      accessToken: mapboxgl.accessToken,
      placeholder: "Select Point A",
      mapboxgl: mapboxgl,
    });
    mapInstance.addControl(originGeocoder, "top-left");

    originGeocoder.on("result", (e) => {
      const coordinates = e.result.geometry.coordinates;
      setOrigin(coordinates);
      new mapboxgl.Marker({ color: "green" })
        .setLngLat(coordinates)
        .addTo(mapInstance);
    });

    const destinationGeocoder = new MapboxGeocoder({
      accessToken: mapboxgl.accessToken,
      placeholder: "Select Point B",
      mapboxgl: mapboxgl,
    });
    mapInstance.addControl(destinationGeocoder, "top-right");

    destinationGeocoder.on("result", (e) => {
      const coordinates = e.result.geometry.coordinates;
      setDestination(coordinates);
      new mapboxgl.Marker({ color: "red" })
        .setLngLat(coordinates)
        .addTo(mapInstance);
    });

    return () => mapInstance.remove();
  }, []);

  useEffect(() => {
    if (origin && destination && map) {
      fetchRoutes(origin, destination);
    }
  }, [origin, destination, map, fetchRoutes]);

  const highlightSelectedRoute = useCallback(
    (index) => {
      routes.forEach((_, idx) => {
        map.setPaintProperty(`route-${idx}`, "line-opacity", idx === index ? 1 : 0.5);
        map.setPaintProperty(`route-${idx}`, "line-width", idx === index ? 7 : 5);
      });
    },
    [map, routes]
  );

  const extractRouteInstructions = useCallback((route) => {
    const instructions = route.legs[0].steps.map((step) => ({
      instruction: step.maneuver.instruction,
      distance: (step.distance / 1000).toFixed(2) + " km",
      location: step.maneuver.location,
    }));
    setRouteInstructions(instructions);
  }, []);

  const sendRouteNotification = useCallback(async (route, phoneNumber) => {
    let nearest = null;
    let minDistance = Infinity;

    hospitalsData.forEach((hospital) => {
      route.legs[0].steps.forEach((step) => {
        const distance = getDistance(step.maneuver.location, hospital.coordinates);
        if (distance < minDistance) {
          minDistance = distance;
          nearest = hospital;
        }
      });
    });

    const message = `AMBULANCE EMERGENCY ALERT\n\n` +
      `Nearest Hospital: ${nearest ? nearest.name : "Not found"}\n` +
      `Hospital Address: ${nearest ? nearest.address : "N/A"}\n` +
      `Distance from Point A: ${minDistance.toFixed(2)} km\n` +
      `Estimated Time: ${(route.legs[0].duration / 60).toFixed(2)} minutes\n\n` +
      `Emergency Contact: ${nearest ? nearest.contact : "N/A"}`;

    try {
      const response = await fetch("http://localhost:5000/send-sms", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          to: phoneNumber,
          message: message,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      if (data.success) {
        console.log("SMS sent successfully");
        alert("Route details sent to the TRAFFIC POLICE INCHARGE!");
      } else {
        console.error("Failed to send SMS:", data.error);
        alert(`Failed to send route details: ${data.error}`);
      }
    } catch (error) {
      console.error("Error:", error);
      alert(`Error sending route details: ${error.message}`);
    }
  }, []);

  const findNearestHospital = useCallback(
    (route) => {
      let nearest = null;
      let minDistance = Infinity;

      hospitalsData.forEach((hospital) => {
        route.legs[0].steps.forEach((step) => {
          const distance = getDistance(step.maneuver.location, hospital.coordinates);
          if (distance < minDistance) {
            minDistance = distance;
            nearest = hospital;
          }
        });
      });

      setNearestHospital(nearest);

      if (nearest) {
        const marker = new mapboxgl.Marker({ color: "blue" }).setLngLat(nearest.coordinates);

        const popup = new mapboxgl.Popup({
          closeButton: false,
          closeOnClick: false,
        }).setHTML(`<h3>${nearest.name}</h3>`);

        marker.setPopup(popup);
        marker.addTo(map);

        alert(`Nearest hospital is ${nearest.name} at a distance of ${minDistance.toFixed(2)} km`);
      }
    },
    [map]
  );

  const searchHospitalsNearOrigin = useCallback(() => {
    if (!origin) {
      alert("Please select Point A first.");
      return;
    }

    const nearbyHospitals = hospitalsData.filter((hospital) => {
      const distance = getDistance(origin, hospital.coordinates);
      return distance <= 5;
    });

    setHospitalsNearOrigin(nearbyHospitals);

    nearbyHospitals.forEach((hospital) => {
      const marker = new mapboxgl.Marker({ color: "blue" }).setLngLat(hospital.coordinates);

      const popup = new mapboxgl.Popup({
        closeButton: false,
        closeOnClick: false,
      }).setHTML(`<h3>${hospital.name}</h3>`);

      marker.setPopup(popup);
      marker.addTo(map);
    });
  }, [origin, map]);

  const setHospitalAsDestination = useCallback(
    (hospitalCoordinates) => {
      setDestination(hospitalCoordinates);

      const existingMarkers = document.getElementsByClassName("mapboxgl-marker");
      Array.from(existingMarkers).forEach((marker) => {
        if (marker.style.color === "red") {
          marker.remove();
        }
      });

      new mapboxgl.Marker({ color: "red" }).setLngLat(hospitalCoordinates).addTo(map);

      if (origin) {
        fetchRoutes(origin, hospitalCoordinates);
      }
    },
    [map, origin, fetchRoutes]
  );

  return (
    <div className="app">
      <header className="header">
        <img src={logo} alt="Logo" className="logo" />
        <h1>Ambulance Route Finder</h1>
      </header>

      <div id="map" className="map-container"></div>

      <div className="search-section">
        <button onClick={searchHospitalsNearOrigin}>Search Hospitals Near Point A</button>
      </div>

      {routes.length > 0 && (
        <div className="routes-section">
          <h2>Available Routes</h2>
          <ul>
            {routes.map((route, index) => (
              <li key={index}>
                <button
                  className="route-button"
                  onClick={() => {
                    setSelectedRoute(route);
                    sendRouteNotification(route, index === 0 ? "+919715134660" : "+919994589355");
                    findNearestHospital(route);
                  }}
                >
                  Route {index + 1}: {route.legs[0].duration / 60} mins,{" "}
                  {(route.legs[0].distance / 1000).toFixed(2)} km
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {selectedRoute && (
        <div className="route-details">
          <h2>Selected Route Details</h2>
          <p>
            Distance: {(selectedRoute.legs[0].distance / 1000).toFixed(2)} km
          </p>
          <p>Estimated Time: {(selectedRoute.legs[0].duration / 60).toFixed(2)} minutes</p>

          <h3>Turn-by-Turn Instructions:</h3>
          <ol>
            {routeInstructions.map((step, index) => (
              <li key={index}>
                {step.instruction} - {step.distance}
              </li>
            ))}
          </ol>
        </div>
      )}

      {hospitalsNearOrigin.length > 0 && (
        <div className="hospitals-near-origin">
          <h2>Hospitals Near Point A</h2>
          <ul>
            {hospitalsNearOrigin.map((hospital, index) => (
              <li key={index}>
                <h3>{hospital.name}</h3>
                <p>
                  <strong>Address:</strong> {hospital.address}
                </p>
                <p>
                  <strong>Contact:</strong> {hospital.contact}
                </p>
                <p>
                  <strong>Emergency Services:</strong> {hospital.emergency ? "Available" : "Not Available"}
                </p>
                <p>
                  <strong>Specialties:</strong>
                </p>
                <ul>
                  {hospital.specialties.map((specialty, idx) => (
                    <li key={idx}>{specialty}</li>
                  ))}
                </ul>
                <p>
                  <strong>Website:</strong>{" "}
                  <a href={hospital.website} target="_blank" rel="noopener noreferrer">
                    Visit Hospital Website
                  </a>
                </p>
                <button onClick={() => setHospitalAsDestination(hospital.coordinates)}>Set as Destination</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {nearestHospital && (
        <div className="hospital-details">
          <h2>Nearest Hospital</h2>
          <h3>{nearestHospital.name}</h3>
          <p>
            <strong>Address:</strong> {nearestHospital.address}
          </p>
          <p>
            <strong>Contact:</strong> {nearestHospital.contact}
          </p>
          <p>
            <strong>Emergency Services:</strong> {nearestHospital.emergency ? "Available" : "Not Available"}
          </p>
          <p>
            <strong>Specialties:</strong>
          </p>
          <ul>
            {nearestHospital.specialties.map((specialty, index) => (
              <li key={index}>{specialty}</li>
            ))}
          </ul>
          <p>
            <strong>Website:</strong>{" "}
            <a href={nearestHospital.website} target="_blank" rel="noopener noreferrer">
              Visit Hospital Website
            </a>
          </p>
        </div>
      )}
    </div>
  );
};

export default App;