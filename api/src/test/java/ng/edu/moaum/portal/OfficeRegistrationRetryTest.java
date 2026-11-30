package ng.edu.moaum.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.lang.reflect.Method;
import java.util.Arrays;

import org.junit.jupiter.api.Test;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.PostMapping;

/**
 * V791 review Q9: the office's registration doors — ICT Support's and the Student edit page's add, drop, restore and submit — run their
 * work in a transaction of their own that DeadlockRetry runs again whole on a passing clash, as the student's own doors do. A door
 * annotated {@code @Transactional} cannot be retried (the transaction PostgreSQL ended is the one it would run in again), so neither
 * handler carries the annotation and each holds the template it runs in. No database.
 */
class OfficeRegistrationRetryTest {

    private static void retried(String className) throws Exception {
        Class<?> c = Class.forName(className);
        Method door = Arrays.stream(c.getDeclaredMethods())
                .filter(m -> m.getName().equals("registrationAct") && m.isAnnotationPresent(PostMapping.class)).findFirst()
                .orElseThrow(() -> new AssertionError("no registration door in " + className));
        assertThat(door.isAnnotationPresent(Transactional.class)).as(className + ": the door begins no transaction the retry would be inside").isFalse();
        assertThat(c.isAnnotationPresent(Transactional.class)).isFalse();
        assertThat(Arrays.stream(c.getDeclaredFields()).anyMatch(f -> f.getType() == TransactionTemplate.class))
                .as(className + ": the door's own transaction").isTrue();
        assertThat(Arrays.stream(c.getDeclaredMethods()).anyMatch(m -> m.getName().equals("registrationActOnce")))
                .as(className + ": the work run once a try").isTrue();
    }

    @Test
    void theOfficeRegistrationDoorsAreRunAgainOnAPassingClash() throws Exception {
        retried("ng.edu.moaum.portal.helpdesk.StudentSupportController");
        retried("ng.edu.moaum.portal.student.StudentEditController");
    }
}
