'use strict';

class Lazy {
  #factory;
  #cached = null;

  constructor(factory) {
    this.#factory = factory;
  }

  get hasValue() {
    return this.#factory == null;
  }

  get value() {
    if (!this.hasValue) this.value = this.#factory();
    return this.#cached;
  }

  set value(value) {
    this.#cached = value;
    this.#factory = null;
  }
}

module.exports = { Lazy };
