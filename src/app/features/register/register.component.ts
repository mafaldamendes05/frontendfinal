import { Component, inject, OnInit, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { catchError, of } from 'rxjs';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './register.component.html',
  styleUrl: './register.component.css'
})
export class RegisterComponent implements OnInit, OnDestroy {

  private http = inject(HttpClient);
  private router = inject(Router);

  // =====================
  // CAROUSEL
  // =====================

  currentSlide = 0;
  totalSlides = 3;
  private intervalId: any;

  ngOnInit(): void {
    this.startCarousel();
  }

  ngOnDestroy(): void {
    clearInterval(this.intervalId);
  }

  startCarousel(): void {
    this.intervalId = setInterval(() => this.nextSlide(), 5000);
  }

  nextSlide(): void {
    this.currentSlide = (this.currentSlide + 1) % this.totalSlides;
  }

  previousSlide(): void {
    this.currentSlide = (this.currentSlide - 1 + this.totalSlides) % this.totalSlides;
  }

  goToSlide(index: number): void {
    this.currentSlide = index;
    clearInterval(this.intervalId);
    this.startCarousel();
  }

  form = {
    name: '',
    email: '',
    password: '',
    phone: '',
    sex: '',
    birthDate: '',
    type: '',
    // Técnico
    employeeNumber: '',
    // Médico
    orderNumber: '',
    specialty: '',
    // Paciente
    processNumber: '',
    bloodGroup: '',
    rhFactor: ''
  };

  loading = false;
  error   = '';
  success = '';

  xmlImportLoading = false;
  xmlImportError   = '';

  importPatientXml(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file  = input.files?.[0];
    if (!file) return;
    input.value = '';

    const reader = new FileReader();
    reader.onload = (e) => {
      const xml = e.target?.result as string;
      this.xmlImportLoading = true;
      this.xmlImportError   = '';

      this.http.post<any>('/api/xml/patients/validate', { xml }).pipe(
        catchError(err => {
          const body = err.error;
          if (body?.validationErrors?.length) {
            this.xmlImportError = `Erros XSD: ${(body.validationErrors as string[]).join(' | ')}`;
          } else {
            this.xmlImportError = body?.error ?? `Erro ${err.status} ao validar XML.`;
          }
          this.xmlImportLoading = false;
          return of(null);
        })
      ).subscribe(res => {
        this.xmlImportLoading = false;
        if (!res) return;
        const d = res.data;
        this.form.name          = d.name          ?? '';
        this.form.email         = d.email         ?? '';
        this.form.phone         = d.phone         ?? '';
        this.form.sex           = d.sex           ?? '';
        this.form.birthDate     = d.birthDate     ?? '';
        this.form.bloodGroup    = d.bloodGroup    ?? '';
        this.form.rhFactor      = d.rhFactor      ?? '';
        this.form.processNumber = d.processNumber ?? '';
        this.form.type          = 'patient';
      });
    };
    reader.readAsText(file);
  }

  get maxBirthDate(): string {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d.toISOString().split('T')[0];
  }

  submit(): void {

    this.loading = true;
    this.error = '';
    this.success = '';

    const payload: any = {
      name:      this.form.name,
      email:     this.form.email,
      password:  this.form.password,
      phone:     this.form.phone,
      sex:       this.form.sex,
      birthDate: this.form.birthDate,
      type:      this.form.type
    };

    if (this.form.type === 'technician') {
      payload.employeeNumber = Number(this.form.employeeNumber);
    } else if (this.form.type === 'doctor') {
      payload.orderNumber = Number(this.form.orderNumber);
      payload.specialty   = this.form.specialty;
    } else if (this.form.type === 'patient') {
      payload.processNumber = Number(this.form.processNumber);
      payload.bloodGroup    = this.form.bloodGroup;
      payload.rhFactor      = this.form.rhFactor;
    }

    this.http
      .post('/api/users/register', payload)
      .subscribe({

        next: () => {
          this.loading = false;

          this.success =
            'Conta criada com sucesso. Pode fazer login.';

          setTimeout(() => {
            this.router.navigate(['/login']);
          }, 1200);
        },

        error: (err: HttpErrorResponse) => {
          this.loading = false;

          this.error =
            err.error?.error ||
            'Não foi possível criar conta';
        }
      });
  }
}