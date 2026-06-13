import {
  Component,
  inject,
  OnInit,
  OnDestroy
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent
implements OnInit, OnDestroy {

  private authService =
    inject(AuthService);

  private router =
    inject(Router);

  email = '';
  password = '';
  loading = false;
  error = '';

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

    this.intervalId = setInterval(() => {

      this.nextSlide();

    }, 5000);
  }

  nextSlide(): void {

    this.currentSlide =
      (this.currentSlide + 1)
      % this.totalSlides;
  }

  previousSlide(): void {

    this.currentSlide =
      (this.currentSlide - 1 + this.totalSlides)
      % this.totalSlides;
  }

  goToSlide(index: number): void {

    this.currentSlide = index;

    clearInterval(this.intervalId);

    this.startCarousel();
  }

  // =====================
  // LOGIN
  // =====================

  submit(): void {

    if (!this.email || !this.password)
      return;

    this.loading = true;
    this.error = '';

    this.authService
      .login(
        this.email,
        this.password
      )
      .subscribe({

        next: () => {

          this.loading = false;

          const userType =
            this.authService
              .user()?.type;

          switch (userType) {

            case 'doctor':
              this.router.navigate([
                '/dashboard'
              ]);
              break;

            case 'technician':
              this.router.navigate([
                '/technician-dashboard'
              ]);
              break;

            case 'patient':
              this.router.navigate([
                '/patient-dashboard'
              ]);
              break;

            case 'admin':
              this.router.navigate([
                '/admin'
              ]);
              break;

            default:
              this.router.navigate([
                '/login'
              ]);
          }
        },

        error: (err: any) => {

          this.loading = false;

          if (err?.name === 'TimeoutError') {
            this.error = 'O servidor demorou demasiado. Tente novamente.';
          } else if (err?.message === 'NO_TOKEN') {
            this.error = 'Email ou password incorretos.';
          } else if (err?.status === 401 || err?.status === 400) {
            this.error = 'Email ou password incorretos.';
          } else if (err?.status === 0) {
            this.error = 'Não foi possível ligar ao servidor.';
          } else {
            this.error = err?.error?.error || 'Não foi possível entrar.';
          }
        }
      });
  }
}