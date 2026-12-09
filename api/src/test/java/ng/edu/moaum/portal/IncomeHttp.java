package ng.edu.moaum.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.client.RestClient;

/**
 * V815: what the income report's integration tests share — a call as an office (with the header that names the ACTING office), the
 * query strings the report and the payment enquiry read, and the few readings of a JSON answer every test makes. The answers are read
 * as they came: a 4xx is a map too (its {@code code}), never an exception.
 */
@SuppressWarnings({"rawtypes", "unchecked"})
final class IncomeHttp {

    static final String INCOME = "/api/v1/finance/income";
    static final String ENQUIRY = "/api/v1/finance/enquiry";

    private final RestClient client;
    private final int port;

    IncomeHttp(int port) {
        this.port = port;
        this.client = RestClient.builder().defaultStatusHandler(status -> true, (request, response) -> { }).build();
    }

    /** a call whose url is already encoded (enc), sent as it is; office is the X-Active-Office header (null: none) */
    ResponseEntity<Map> send(String token, String office, HttpMethod method, String url, Object body, Map<String, String> headers) {
        RestClient.RequestBodySpec spec = client.method(method).uri(URI.create("http://localhost:" + port + url))
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .header("X-Reason", "integration test")
                .contentType(MediaType.APPLICATION_JSON);
        if (office != null) spec = spec.header("X-Active-Office", office);
        if (headers != null) {
            for (Map.Entry<String, String> h : headers.entrySet()) spec = spec.header(h.getKey(), h.getValue());
        }
        return (body == null ? spec : spec.body(body)).retrieve().toEntity(Map.class);
    }

    ResponseEntity<Map> get(String token, String url) {
        return send(token, null, HttpMethod.GET, url, null, null);
    }

    /** a GET acting as the office named (the token may carry several) */
    ResponseEntity<Map> getAs(String token, String office, String url) {
        return send(token, office, HttpMethod.GET, url, null, null);
    }

    ResponseEntity<Map> post(String token, String url, Object body) {
        return send(token, null, HttpMethod.POST, url, body, null);
    }

    ResponseEntity<Map> put(String token, String url, Object body) {
        return send(token, null, HttpMethod.PUT, url, body, null);
    }

    static String enc(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8);
    }

    /** "a=1&b=2" from alternating names and values, each value encoded; a null or blank value is left out */
    static String query(String... nameValue) {
        StringBuilder q = new StringBuilder();
        for (int i = 0; i + 1 < nameValue.length; i += 2) {
            if (nameValue[i + 1] == null || nameValue[i + 1].isBlank()) continue;
            if (q.length() > 0) q.append('&');
            q.append(nameValue[i]).append('=').append(enc(nameValue[i + 1]));
        }
        return q.toString();
    }

    static Map<String, Object> ok(ResponseEntity<Map> r) {
        assertThat(r.getStatusCode().value()).as(String.valueOf(r.getBody())).isEqualTo(200);
        return (Map<String, Object>) r.getBody();
    }

    /** the answer is a refusal with this status, and for a 422 this code */
    static void refused(ResponseEntity<Map> r, int status, String code) {
        assertThat(r.getStatusCode().value()).as(String.valueOf(r.getBody())).isEqualTo(status);
        if (code != null) assertThat(String.valueOf(r.getBody())).contains(code);
    }

    static BigDecimal bd(Object o) {
        return new BigDecimal(String.valueOf(o));
    }

    static List<Map<String, Object>> rows(Object o) {
        return (List<Map<String, Object>>) o;
    }

    static Map<String, Object> map(Object o) {
        return (Map<String, Object>) o;
    }
}
