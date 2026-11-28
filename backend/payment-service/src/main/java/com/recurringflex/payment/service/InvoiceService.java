package com.recurringflex.payment.service;

import com.recurringflex.payment.model.Invoice;
import com.recurringflex.payment.model.Payment;
import com.recurringflex.payment.repository.InvoiceRepository;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class InvoiceService {

    private final InvoiceRepository invoiceRepository;

    public InvoiceService(InvoiceRepository invoiceRepository) {
        this.invoiceRepository = invoiceRepository;
    }

    public Invoice createForPayment(Payment payment) {
        if (!"SUCCESS".equals(payment.getStatus())) {
            return null;
        }
        String reference = payment.getReferenceId() != null ? payment.getReferenceId() : "PMT-" + payment.getId();
        String invoiceNumber = "INV-" + reference;
        if (invoiceRepository.findByInvoiceNumber(invoiceNumber).isPresent()) {
            invoiceNumber = invoiceNumber + "-" + System.currentTimeMillis();
        }
        Invoice invoice = new Invoice(invoiceNumber, payment.getId(), payment.getUserId(),
                payment.getAmount(), payment.getCurrency(), "PAID");
        return invoiceRepository.save(invoice);
    }

    public Invoice getByNumber(String invoiceNumber) {
        return invoiceRepository.findByInvoiceNumber(invoiceNumber)
                .orElseThrow(() -> new RuntimeException("Invoice not found: " + invoiceNumber));
    }

    public List<Invoice> getByUser(Long userId) {
        return invoiceRepository.findByUserIdOrderByIssuedAtDesc(userId);
    }
}
