export const environment = {
    production: true,
    gatewayPath: 'https://wegrowindiaapp.com/services/',
    MAP_API_KEY: 'AIzaSyBMH6O__K5BpmQ-Dd3hbhhHrJ1UPfFJs3c',
    // MAP_API_KEY: 'AIzaSyCYKJdymo-OpaC4tk4-4AGz1JfLrI5avms',
    // Map ID for Advanced Markers. 'DEMO_MAP_ID' is Google's test ID; create a real one in Cloud Console > Map Management.
    MAP_ID: 'ec5efe657183906df4e86ee0',
    // MAP_ID: 'b7f47d9a21f5573963cd6bf3',
    // Answer tracking-api calls from the in-browser mock until the backend is ready.
    useTrackingMocks: true,
    // true = answer the Business Sourcing screens from the in-browser mock. false = real global-api (Voter ID and penny drop go to Cashfree; Aadhaar eKYC is mocked on the server for now).
    useBusinessSourcingMocks: false,
    // These Business Sourcing endpoints go to the real backend while the mock answers the rest. Format 'METHOD path'; {x} = one segment.
    businessSourcingLiveEndpoints: [] as string[],
    // Live GPS fixes and alarms (STOMP over SockJS; the access token goes in ?token=). Topics per employee:
    // /topic/employee/{employeeId}/gps and /topic/employee/{employeeId}/alarms. Empty = polling only.
    liveSocketUrl: 'https://wegrowindiaapp.com/tracking/ws/live',
    // GPS service (same server as the socket): GET {gpsServiceUrl}/api/v1/gps?employeeId= = today's fixes, sent with Authorization: Bearer <access token>.
    gpsServiceUrl: 'https://wegrowindiaapp.com/tracking',
    // Step-by-step integration: these tracking-api endpoints go to the real backend while the mock answers the rest.
    // Format 'METHOD path'; {x} matches one GUID segment. Add each endpoint here once the backend has it.
    trackingLiveEndpoints: [
      'GET organization-units', // A2 (contract: branches)
      'GET field-officers', // A3
      'POST jobs/search', // B1
      'GET jobs/{id}', // B2
      'GET jobs/{id}/history', // B3
      'GET jobs/task-points', // B4
      'POST v2/geo-tags/points/search', // B5a task picker list (1 Dec 2026; replaces GET geo-tags/points)
      'POST geo-tags/points/map', // B5b task picker map
      'POST geo-tags/points/select', // B5c task picker Select all / in view / Draw area
      'GET user-wise-branches', // Geo Tags filter: the user's branches (2 Dec 2026)
      'GET branch-wise-credit-officers', // Geo Tags filter: Credit Officers of a branch
      'GET credit-officer-wise-groups', // Geo Tags filter: groups of a Credit Officer
      'POST jobs', // C1
      'POST jobs/{id}/tasks', // C2
      'PUT jobs/{id}/transfer', // C3
      'PUT jobs/{id}/extend', // C4
      'PUT jobs/{id}/cancel', // C5
      'PUT jobs/{id}/tasks/{taskId}/cancel', // C6
      'PUT jobs/{id}/tasks/{taskId}/reject', // C7
      'POST geo-tags/search', // E1 (Geo Tags page; paged POST since 19 Nov 2026, was GET geo-tags)
      'POST geo-tags/employees/search', // Employee Visit picker: employees by home geo-tagged or not (4 Dec 2026)
      'POST od-members/search', // D1 (OD Members page)
      'POST groups/search', // D2 (OD Members Group filter)
      'GET jobs/open', // D3 (Add to job: existing open jobs)
    ],
};
