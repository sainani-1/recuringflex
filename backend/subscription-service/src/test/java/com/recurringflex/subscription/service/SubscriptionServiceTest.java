package com.recurringflex.subscription.service;

import com.recurringflex.subscription.client.PaymentClient;
import com.recurringflex.subscription.client.UserClient;
import com.recurringflex.subscription.model.Plan;
import com.recurringflex.subscription.model.Subscription;
import com.recurringflex.subscription.model.SubscriptionStatus;
import com.recurringflex.subscription.repository.PlanRepository;
import com.recurringflex.subscription.repository.SubscriptionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SubscriptionServiceTest {

    @Mock
    private SubscriptionRepository subscriptionRepository;

    @Mock
    private PlanRepository planRepository;

    @Mock
    private PaymentClient paymentClient;

    @Mock
    private UserClient userClient;

    @InjectMocks
    private SubscriptionService service;

    @BeforeEach
    void setUp() {
        lenient().when(paymentClient.chargePayment(any())).thenReturn(Map.of("status", "SUCCESS"));
    }

    @Test
    void activationCreatesActiveSubscriptionAndChargesPayment() {
        Plan plan = plan(9.99, 30);
        when(planRepository.findById(3L)).thenReturn(Optional.of(plan));
        when(userClient.getUserById(42L)).thenReturn(Map.of("id", 42, "username", "alice"));
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(invocation -> {
            Subscription subscription = invocation.getArgument(0);
            subscription.setId(9L);
            return subscription;
        });

        Subscription result = service.activateSubscription(42L, 3L, true);

        assertThat(result.getStatus()).isEqualTo(SubscriptionStatus.ACTIVE);
        assertThat(result.getUserId()).isEqualTo(42L);
        assertThat(result.isAutoRenew()).isTrue();
        assertThat(result.getEndDate()).isAfter(result.getStartDate());
        assertThat(result.getEndDate()).isEqualTo(result.getStartDate().plusDays(30));
        verify(paymentClient).chargePayment(argThat(request ->
                request.get("referenceId").equals("SUB-9")
                        && request.get("amount").equals(9.99)
                        && request.get("userId").equals(42L)
                        && request.get("description").equals("Subscription activation")));
    }

    @Test
    void activationRejectsMissingOrInactivePlanAndMissingUser() {
        when(planRepository.findById(3L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.activateSubscription(42L, 3L, true))
                .hasMessage("Plan not found with id: 3");

        Plan inactive = plan(9.99, 30);
        inactive.setActive(false);
        when(planRepository.findById(4L)).thenReturn(Optional.of(inactive));
        assertThatThrownBy(() -> service.activateSubscription(42L, 4L, true))
                .hasMessage("Plan is not active");

        when(planRepository.findById(5L)).thenReturn(Optional.of(plan(9.99, 30)));
        when(userClient.getUserById(42L)).thenReturn(null);
        assertThatThrownBy(() -> service.activateSubscription(42L, 5L, true))
                .hasMessage("User not found with id: 42");

        verifyNoInteractions(paymentClient);
        verify(subscriptionRepository, never()).save(any());
    }

    @Test
    void renewalExtendsFromFutureEndDateAndIncrementsCounter() {
        LocalDateTime endDate = LocalDateTime.now().plusDays(5);
        Subscription subscription = subscription(1L, 42L, plan(29.99, 90), endDate, true);
        when(subscriptionRepository.findById(1L)).thenReturn(Optional.of(subscription));
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Subscription result = service.renewSubscription(1L);

        assertThat(result.getStartDate()).isEqualTo(endDate);
        assertThat(result.getEndDate()).isEqualTo(endDate.plusDays(90));
        assertThat(result.getStatus()).isEqualTo(SubscriptionStatus.ACTIVE);
        assertThat(result.getRenewalCount()).isEqualTo(1);
        verify(paymentClient).chargePayment(argThat(request ->
                request.get("description").equals("Subscription renewal")));
    }

    @Test
    void renewalOfExpiredSubscriptionStartsNow() {
        Subscription subscription = subscription(2L, 42L, plan(9.99, 30),
                LocalDateTime.now().minusDays(1), true);
        when(subscriptionRepository.findById(2L)).thenReturn(Optional.of(subscription));
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(invocation -> invocation.getArgument(0));

        LocalDateTime before = LocalDateTime.now();
        Subscription result = service.renewSubscription(2L);
        LocalDateTime after = LocalDateTime.now();

        assertThat(result.getStartDate()).isBetween(before, after);
        assertThat(result.getEndDate()).isBetween(before.plusDays(30), after.plusDays(30));
    }

    @Test
    void cancelledSubscriptionCannotBeRenewed() {
        Subscription subscription = subscription(3L, 42L, plan(9.99, 30),
                LocalDateTime.now().plusDays(1), false);
        subscription.setStatus(SubscriptionStatus.CANCELLED);
        when(subscriptionRepository.findById(3L)).thenReturn(Optional.of(subscription));

        assertThatThrownBy(() -> service.renewSubscription(3L))
                .hasMessage("Cannot renew a cancelled subscription");
        verifyNoInteractions(paymentClient);
    }

    @Test
    void cancellationSetsCancelledStatusAndDisablesAutoRenew() {
        Subscription subscription = subscription(4L, 42L, plan(9.99, 30),
                LocalDateTime.now().plusDays(1), true);
        when(subscriptionRepository.findById(4L)).thenReturn(Optional.of(subscription));
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Subscription result = service.cancelSubscription(4L);

        assertThat(result.getStatus()).isEqualTo(SubscriptionStatus.CANCELLED);
        assertThat(result.isAutoRenew()).isFalse();
        verify(subscriptionRepository).save(subscription);
    }

    @Test
    void getSubscriptionByIdThrowsWhenMissing() {
        when(subscriptionRepository.findById(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getSubscriptionById(99L))
                .hasMessage("Subscription not found with id: 99");
    }

    @Test
    void expireDueSubscriptionsMarksActiveSubscriptionsExpired() {
        Subscription dueOne = subscription(10L, 42L, plan(9.99, 30), LocalDateTime.now().minusDays(1), true);
        Subscription dueTwo = subscription(11L, 43L, plan(9.99, 30), LocalDateTime.now().minusHours(1), true);
        when(subscriptionRepository.findByStatusAndEndDateBefore(
                org.mockito.ArgumentMatchers.eq(SubscriptionStatus.ACTIVE), any(LocalDateTime.class)))
                .thenReturn(List.of(dueOne, dueTwo));

        int expired = service.expireDueSubscriptions();

        assertThat(expired).isEqualTo(2);
        assertThat(dueOne.getStatus()).isEqualTo(SubscriptionStatus.EXPIRED);
        assertThat(dueTwo.getStatus()).isEqualTo(SubscriptionStatus.EXPIRED);
        verify(subscriptionRepository).saveAll(List.of(dueOne, dueTwo));
    }

    @Test
    void renewDueSubscriptionsOnlyRenewsSubscriptionsInsideRenewalWindow() {
        Subscription due = subscription(20L, 42L, plan(9.99, 30), LocalDateTime.now().plusHours(1), true);
        Subscription later = subscription(21L, 42L, plan(9.99, 30), LocalDateTime.now().plusDays(5), true);
        when(subscriptionRepository.findByStatusAndAutoRenewTrue(SubscriptionStatus.ACTIVE))
                .thenReturn(List.of(due, later));
        when(subscriptionRepository.findById(20L)).thenReturn(Optional.of(due));
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(invocation -> invocation.getArgument(0));

        int renewed = service.renewDueSubscriptions();

        assertThat(renewed).isEqualTo(1);
        assertThat(due.getRenewalCount()).isEqualTo(1);
        assertThat(later.getRenewalCount()).isZero();
        verify(paymentClient).chargePayment(any());
    }

    @Test
    void queryMethodsDelegateToRepository() {
        Subscription subscription = subscription(30L, 42L, plan(9.99, 30), LocalDateTime.now().plusDays(1), true);
        when(subscriptionRepository.findByUserId(42L)).thenReturn(List.of(subscription));
        when(subscriptionRepository.findAll()).thenReturn(List.of(subscription));

        assertThat(service.getSubscriptionsByUser(42L)).containsExactly(subscription);
        assertThat(service.getAllSubscriptions()).containsExactly(subscription);
    }

    private Plan plan(double price, int durationDays) {
        Plan plan = new Plan("Pro", "desc", "features", BigDecimal.valueOf(price), null, durationDays);
        plan.setId(3L);
        return plan;
    }

    private Subscription subscription(Long id, Long userId, Plan plan, LocalDateTime endDate, boolean autoRenew) {
        Subscription subscription = new Subscription(userId, plan, SubscriptionStatus.ACTIVE,
                endDate.minusDays(plan.getDurationDays()), endDate, autoRenew);
        subscription.setId(id);
        return subscription;
    }
}
