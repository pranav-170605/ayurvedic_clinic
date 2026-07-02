/**
 * AYURSMART PUBLIC LANDING PAGE LOGIC
 * GSAP animations, theme toggle, lightbox gallery, FAQs accordion
 */

document.addEventListener('DOMContentLoaded', () => {
  // 1. FLOATING LEAF PARTICLES GENERATOR
  const leafContainer = document.getElementById('leaf-container');
  const leafSymbols = ['🍁', '🍃', '🌿', '🌱'];
  const maxLeaves = 15;

  function createLeaf() {
    const leaf = document.createElement('div');
    leaf.className = 'leaf-particle';
    
    // Random position and scaling
    leaf.style.left = Math.random() * 100 + 'vw';
    const scale = Math.random() * 0.8 + 0.4;
    leaf.style.transform = `scale(${scale})`;
    
    // Random duration and delay
    const duration = Math.random() * 15 + 15; // 15s to 30s
    leaf.style.animationDuration = duration + 's';
    leaf.style.animationDelay = Math.random() * -20 + 's'; // start floating immediately at random stages
    
    leafContainer.appendChild(leaf);

    // Remove leaf when animation finishes
    setTimeout(() => {
      leaf.remove();
      createLeaf();
    }, duration * 1000);
  }

  // Populate initial leaves
  for (let i = 0; i < maxLeaves; i++) {
    createLeaf();
  }

  // 2. LOADING SCREEN PROGRESS SIMULATION
  const loadingScreen = document.getElementById('loading-screen');
  const progressBar = document.getElementById('loader-progress');
  let progress = 0;

  const interval = setInterval(() => {
    progress += Math.floor(Math.random() * 15) + 5;
    if (progress >= 100) {
      progress = 100;
      clearInterval(interval);
      
      // Hide loading screen with fade out
      setTimeout(() => {
        loadingScreen.style.opacity = '0';
        setTimeout(() => {
          loadingScreen.style.display = 'none';
          // Initialize GSAP Entrance Animations once loaded
          initGSAPAnimations();
        }, 800);
      }, 300);
    }
    progressBar.style.width = progress + '%';
  }, 50);

  // 3. THEME TOGGLER (DARK / LIGHT)
  const themeToggleBtn = document.getElementById('theme-toggle');
  const themeIcon = document.getElementById('theme-icon');
  const htmlEl = document.documentElement;

  // Retrieve existing choice or default to dark
  const currentTheme = localStorage.getItem('theme') || 'dark';
  htmlEl.setAttribute('data-theme', currentTheme);
  updateThemeIcon(currentTheme);

  themeToggleBtn.addEventListener('click', () => {
    const newTheme = htmlEl.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    htmlEl.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
    updateThemeIcon(newTheme);
  });

  function updateThemeIcon(theme) {
    if (theme === 'light') {
      themeIcon.className = 'fa-solid fa-moon';
      themeToggleBtn.title = 'Switch to Dark Mode';
    } else {
      themeIcon.className = 'fa-solid fa-sun';
      themeToggleBtn.title = 'Switch to Light Mode';
    }
  }

  // 4. GSAP SCROLLTRIGGER ANIMATIONS
  function initGSAPAnimations() {
    if (typeof gsap === 'undefined') return;

    gsap.registerPlugin(ScrollTrigger);

    // Hero entrance
    const heroTimeline = gsap.timeline();
    heroTimeline.from('.hero-subtitle', { opacity: 0, y: -20, duration: 0.6, ease: 'power2.out' })
                .from('.hero-title', { opacity: 0, y: 30, duration: 0.8, ease: 'power3.out' }, '-=0.4')
                .from('.hero-desc', { opacity: 0, y: 20, duration: 0.6, ease: 'power2.out' }, '-=0.5')
                .from('.hero-ctas .btn-premium', { opacity: 0, scale: 0.9, stagger: 0.15, duration: 0.5, ease: 'back.out(1.7)' }, '-=0.3');

    // Scroll reveal sections
    gsap.utils.toArray('.section-padding').forEach(section => {
      gsap.from(section.querySelectorAll('.section-subtitle, .section-title, p, .stats-grid, .timeline'), {
        scrollTrigger: {
          trigger: section,
          start: 'top 80%',
          toggleActions: 'play none none none'
        },
        opacity: 0,
        y: 40,
        duration: 0.8,
        stagger: 0.15,
        ease: 'power2.out'
      });
    });

    // Treatments cards staggered reveal
    gsap.from('.treatment-card', {
      scrollTrigger: {
        trigger: '.treatment-grid',
        start: 'top 85%',
      },
      opacity: 0,
      y: 50,
      scale: 0.95,
      duration: 0.8,
      stagger: 0.2,
      ease: 'power3.out'
    });

    // Stats counter animation
    gsap.from('#stat-years', {
      scrollTrigger: '#about',
      innerText: 0,
      duration: 2,
      snap: { innerText: 1 },
      ease: 'power1.out'
    });
    
    gsap.from('#stat-patients', {
      scrollTrigger: '#about',
      innerText: 0,
      duration: 2,
      snap: { innerText: 50 },
      ease: 'power1.out'
    });
  }

  // 5. TREATMENT DETAIL MODAL BINDINGS
  const treatmentModal = document.getElementById('treatmentModal');
  if (treatmentModal) {
    const modalName = document.getElementById('treatmentModalName');
    const modalDuration = document.getElementById('treatmentModalDuration');
    const modalProcess = document.getElementById('treatmentModalProcess');

    document.querySelectorAll('.open-treatment-modal').forEach(btn => {
      btn.addEventListener('click', function() {
        modalName.innerText = this.getAttribute('data-treatment');
        modalDuration.innerText = this.getAttribute('data-duration');
        modalProcess.innerText = this.getAttribute('data-process');
        
        const bootstrapModal = new bootstrap.Modal(treatmentModal);
        bootstrapModal.show();
      });
    });
  }

  // 6. GALLERY LIGHTBOX MODAL
  const lightbox = document.getElementById('gallery-lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxClose = document.getElementById('lightbox-close-btn');

  document.querySelectorAll('.gallery-item').forEach(item => {
    item.addEventListener('click', () => {
      const src = item.getAttribute('data-src');
      lightboxImg.src = src;
      lightbox.style.display = 'flex';
    });
  });

  if (lightboxClose) {
    lightboxClose.addEventListener('click', () => {
      lightbox.style.display = 'none';
    });
  }

  if (lightbox) {
    lightbox.addEventListener('click', (e) => {
      if (e.target === lightbox) {
        lightbox.style.display = 'none';
      }
    });
  }

  // 7. FAQ ACCORDION INTERACTION
  document.querySelectorAll('.faq-trigger').forEach(trigger => {
    trigger.addEventListener('click', () => {
      const parent = trigger.parentElement;
      const isActive = parent.classList.contains('active');
      
      // Close all FAQs first
      document.querySelectorAll('.faq-item').forEach(item => {
        item.classList.remove('active');
      });

      // Toggle clicked FAQ
      if (!isActive) {
        parent.classList.add('active');
      }
    });
  });

  // 8. CONTACT ENQUIRY FORM SUBMISSION (Simulated)
  const enquiryForm = document.getElementById('enquiry-form');
  const successAlert = document.getElementById('enq-success-alert');

  if (enquiryForm) {
    enquiryForm.addEventListener('submit', (e) => {
      e.preventDefault();
      
      const name = document.getElementById('enq-name').value;
      const mobile = document.getElementById('enq-mobile').value;
      const message = document.getElementById('enq-message').value;

      console.log(`Enquiry Submitted:\nName: ${name}\nMobile: ${mobile}\nMessage: ${message}`);
      
      // Simulate SMS alert and console logs
      successAlert.classList.remove('d-none');
      enquiryForm.reset();

      setTimeout(() => {
        successAlert.classList.add('d-none');
      }, 6000);
    });
  }
});
