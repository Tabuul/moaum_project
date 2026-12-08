package ng.edu.moaum.portal.iam;

import java.net.URI;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import ng.edu.moaum.portal.shared.AuditContextHolder;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/iam")
class IamController {

    private final PersonService people;
    private final WaitingRepository waiting;
    private final ng.edu.moaum.portal.shared.OfficeScope scope;

    IamController(PersonService people, WaitingRepository waiting, ng.edu.moaum.portal.shared.OfficeScope scope) {
        this.people = people;
        this.waiting = waiting;
        this.scope = scope;
    }

    /** V325: the acting office's scope, explained — what the grant holds, what the desk reads, and when the grant
     *  did not answer, why. Any signed-in office may ask about its own. */
    @GetMapping("/me/scope")
    @org.springframework.transaction.annotation.Transactional(readOnly = true)
    Map<String, Object> myScope() {
        Map<String, Object> out = scope.explain();
        if (out == null) {
            Map<String, Object> none = new LinkedHashMap<>();
            none.put("office", null);
            none.put("bounded", false);
            none.put("resolved", false);
            return none;
        }
        return out;
    }

    /** The current principal: who, acting as what, with which offices available. */
    @GetMapping("/me")
    Map<String, Object> me(Authentication authentication) {
        Map<String, Object> me = new LinkedHashMap<>();
        me.put("actorId", authentication.getName());
        me.put("activeOffice", AuditContextHolder.current().map(c -> c.actorOffice()).orElse(null));
        me.put("offices", authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .filter(a -> a.startsWith("OFFICE_"))
                .map(a -> a.substring("OFFICE_".length()))
                .toList());
        me.put("correlationId", AuditContextHolder.current().map(c -> c.correlationId().toString()).orElse(null));
        /* V767: a student's or an applicant's screens draw their own name, number and menu from their own record, show none of the
         * University's queues, and the portal asks this on every screen they open: the staff record and the University's queues
         * (WaitingRepository.waiting, a count over the whole register) are not read for them. A student keeps the bell — their own
         * unread notices on s/notifications, read for them alone — which the screens that hand this answer to the shell show */
        boolean studentOffice = authentication.getAuthorities().stream().anyMatch(a -> "OFFICE_student".equals(a.getAuthority()));
        boolean ownPortal = studentOffice || authentication.getAuthorities().stream().anyMatch(a -> "OFFICE_applicant".equals(a.getAuthority()));
        if (ownPortal) {
            me.put("name", null);
            me.put("staffNumber", null);
            Map<String, String> bell = new LinkedHashMap<>();
            if (studentOffice) {
                try {
                    waiting.unread(bell, UUID.fromString(authentication.getName()), true);
                } catch (RuntimeException notCounted) {
                    // the bell is a convenience: a count that cannot be read never fails the sign-in
                }
            }
            me.put("waiting", bell);
        } else {
            try {
                Person person = people.get(UUID.fromString(authentication.getName()));
                me.put("name", person.surname() + ", " + person.givenNames());
                me.put("staffNumber", person.staffNumber());
            } catch (RuntimeException noPerson) {
                me.put("name", null);
                me.put("staffNumber", null);
            }
            /* what waits in each queue, by menu item: the menu draws these, and nothing invented; V425: and the bell — the
             * signed-in person's unread portal notices, on the item that opens them */
            Map<String, String> queues = new LinkedHashMap<>(waiting.waiting());
            try {
                waiting.unread(queues, UUID.fromString(authentication.getName()), false);
            } catch (RuntimeException notCounted) {
                // the bell is a convenience: a count that cannot be read never fails the sign-in
            }
            me.put("waiting", queues);
            /* V813: an item a menu shows only to the person it is for — MBBS Cohorts on a Dean's and a Faculty Officer's menu, for the
             * faculty that runs the programme alone (any other is refused by the page) */
            String acting = AuditContextHolder.current().map(c -> c.actorOffice()).orElse(null);
            if ("dean".equals(acting) || "facultyofficer".equals(acting)) {
                try {
                    if (waiting.reachesMbbsCohorts()) me.put("flags", List.of("mbbscohorts"));
                } catch (RuntimeException notRead) {
                    // a convenience: the item is left off, never the sign-in failed
                }
            }
        }
        /* V430: "how do we reach you" — asked on the first screen while the portal holds no usable e-mail or phone for the
         * person (a student's own contact, a staff member's record), unless they put it off in the last seven days */
        try {
            boolean student = authentication.getAuthorities().stream().anyMatch(a -> "OFFICE_student".equals(a.getAuthority()));
            boolean applicant = authentication.getAuthorities().stream().anyMatch(a -> "OFFICE_applicant".equals(a.getAuthority()));
            if (!applicant) {
                Map<String, Object> prompt = waiting.contactPrompt(UUID.fromString(authentication.getName()), student);
                if (prompt != null) {
                    Map<String, Object> p = new LinkedHashMap<>(prompt);
                    p.put("kind", student ? "student" : "person");
                    me.put("contactPrompt", p);
                }
            }
        } catch (RuntimeException notAsked) {
            // the prompt is a convenience: a record that cannot be read never fails the sign-in
        }
        /* V575: a contact a department uploaded that the student has not confirmed — asked on the first screen until it is confirmed
         * by a code sent to it or said not to be theirs; no reset link goes to it meanwhile */
        try {
            if (authentication.getAuthorities().stream().anyMatch(a -> "OFFICE_student".equals(a.getAuthority()))) {
                Map<String, Object> c = waiting.contactConfirm(UUID.fromString(authentication.getName()));
                if (c != null) me.put("contactConfirm", c);
            }
        } catch (RuntimeException notAsked) {
            // a convenience: never fails the sign-in
        }
        /* V441: the Privacy Policy (or another legal document) published since the person last accepted one — asked once per
         * version, by the person's own act, never again for an unchanged one; a CBT-only token is nobody's account */
        try {
            boolean student = authentication.getAuthorities().stream().anyMatch(a -> "OFFICE_student".equals(a.getAuthority()));
            boolean applicant = authentication.getAuthorities().stream().anyMatch(a -> "OFFICE_applicant".equals(a.getAuthority()));
            boolean person = authentication.getAuthorities().stream().anyMatch(a -> a.getAuthority().startsWith("OFFICE_") && !"OFFICE_putmecbt".equals(a.getAuthority()));
            String subjectKind = student ? "STUDENT" : applicant ? "APPLICANT" : person ? "STAFF" : null;
            if (subjectKind != null) {
                List<Map<String, Object>> needed = waiting.policyAcceptanceNeeded(subjectKind, UUID.fromString(authentication.getName()));
                if (!needed.isEmpty()) {
                    me.put("privacyPrompt", Map.of("subjectKind", subjectKind, "documents", needed));
                }
            }
        } catch (RuntimeException notAsked) {
            // the prompt is a convenience: a record that cannot be read never fails the sign-in
        }
        /* V749: the blood group the identity card prints, not yet confirmed — asked on the student's dashboard at every visit until the
         * student confirms it (or the card desk records it); with the value on the record, if any, to start from */
        try {
            if (authentication.getAuthorities().stream().anyMatch(a -> "OFFICE_student".equals(a.getAuthority()))) {
                Map<String, Object> b = waiting.bloodGroupPrompt(UUID.fromString(authentication.getName()));
                if (b != null) me.put("bloodGroupPrompt", b);
            }
        } catch (RuntimeException notAsked) {
            // a convenience: never fails the sign-in
        }
        /* V749: a member of staff's identity information — the photograph enhanced and accepted, the e-mail verified, the blood group
         * confirmed — asked on the dashboard until all three are done; only of a member of staff in the University's service (V698) */
        try {
            boolean student = authentication.getAuthorities().stream().anyMatch(a -> "OFFICE_student".equals(a.getAuthority()));
            boolean applicant = authentication.getAuthorities().stream().anyMatch(a -> "OFFICE_applicant".equals(a.getAuthority()));
            boolean staff = authentication.getAuthorities().stream().anyMatch(a -> a.getAuthority().startsWith("OFFICE_") && !"OFFICE_putmecbt".equals(a.getAuthority()));
            if (staff && !student && !applicant) {
                Map<String, Object> s = waiting.staffIdentity(UUID.fromString(authentication.getName()));
                if (Boolean.TRUE.equals(s.get("staff")) && !Boolean.TRUE.equals(s.get("complete"))) {
                    Map<String, Object> p = new LinkedHashMap<>();
                    p.put("photo", s.get("photo"));
                    p.put("email", s.get("email"));
                    p.put("bloodGroup", s.get("bloodGroup"));
                    p.put("complete", false);
                    me.put("identityPrompt", p);
                }
            }
        } catch (RuntimeException notAsked) {
            // a convenience: never fails the sign-in
        }
        if (authentication instanceof org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken t) {
            me.put("sessionId", t.getToken().getClaimAsString("sid"));
        }
        return me;
    }

    /**
     * Whether the session still stands, and nothing else: the token verified, and its server-side session neither ended,
     * expired nor idle past the policy — the security chain refuses each with 401 (AuditContextFilter, SessionGuard)
     * before this method runs. The portal asks it on every page it opens, so it reads no person and counts no queue.
     */
    @GetMapping("/session")
    ResponseEntity<Void> session() {
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/persons/{id}")
    @PreAuthorize("hasAnyAuthority('OFFICE_registrar','OFFICE_dregistrar','OFFICE_hrm','OFFICE_ict','OFFICE_admin','OFFICE_super')")
    Map<String, Object> person(@PathVariable UUID id) {
        Person person = people.get(id);
        List<OfficeAssignment> assignments = people.assignments(id);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("person", person);
        body.put("officeAssignments", assignments);
        return body;
    }

    record NewPerson(@Size(max = 40) String staffNumber,
                     @NotBlank @Size(max = 120) String surname,
                     @NotBlank @Size(max = 200) String givenNames,
                     @Size(max = 320) String email, @Size(max = 40) String phone) {
    }

    @PostMapping("/persons")
    @PreAuthorize("hasAnyAuthority('OFFICE_registrar','OFFICE_dregistrar','OFFICE_hrm','OFFICE_ict','OFFICE_admin','OFFICE_super')")
    ResponseEntity<Person> create(@Valid @RequestBody NewPerson request) {
        Person person = people.create(request.staffNumber(), request.surname(), request.givenNames(), request.email(), request.phone());
        return ResponseEntity.created(URI.create("/api/v1/iam/persons/" + person.id())).body(person);
    }

    record Contact(@Size(max = 320) String email, @Size(max = 40) String phone) {
    }

    /** the Registry sets a staff member's email and phone — where a reset and any notice are sent */
    @PutMapping("/persons/{id}/contact")
    @PreAuthorize("hasAnyAuthority('OFFICE_registrar','OFFICE_dregistrar','OFFICE_hrm','OFFICE_ict','OFFICE_admin','OFFICE_super')")
    Person contact(@PathVariable UUID id, @Valid @RequestBody Contact request) {
        return people.setContact(id, request.email(), request.phone());
    }

    record NewGrant(@NotBlank String officeCode,
                    @NotBlank @Pattern(regexp = "institution|college|faculty|department|programme|course|unit|platform|level") String scopeKind,
                    String scopeId,
                    @NotBlank @Size(max = 400) String instrument,
                    LocalDate validFrom,
                    LocalDate validTo) {
    }

    @PostMapping("/persons/{id}/office-assignments")
    @PreAuthorize("hasAnyAuthority('OFFICE_registrar','OFFICE_dregistrar','OFFICE_vc','OFFICE_super','OFFICE_ict','OFFICE_admin')")
    ResponseEntity<OfficeAssignment> grant(@PathVariable UUID id, @Valid @RequestBody NewGrant request) {
        OfficeAssignment grant = people.grant(id, request.officeCode(), request.scopeKind(), request.scopeId(),
                request.instrument(), request.validFrom(), request.validTo());
        return ResponseEntity.created(URI.create("/api/v1/iam/persons/" + id + "/office-assignments/" + grant.id())).body(grant);
    }
}
